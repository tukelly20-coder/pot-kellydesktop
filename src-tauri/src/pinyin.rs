use crate::error::Error;
#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;
use std::io::{BufRead, BufReader, Write};
use std::process::{Command, Stdio};
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

// One-shot pypinyin worker: a fresh Python process is spawned per call, fed a
// single JSON-encoded line on stdin and read back a single JSON-encoded line on
// stdout. A hard timeout kills the process if it ever hangs, so a broken worker
// can never block the caller (and the Ollama stream) forever.
const PY_SCRIPT: &str = r#"
import sys, json, re, unicodedata
try:
    sys.stdin.reconfigure(encoding='utf-8')
    sys.stdout.reconfigure(encoding='utf-8')
except Exception:
    pass
from pypinyin import pinyin, Style

def repl(m):
    run = m.group(0)
    py = pinyin(run, style=Style.TONE)
    flat = ' '.join(item[0] for item in py)
    return run + ' [' + flat + ']'

# Normalize Kangxi radicals / CJK radicals / compatibility ideographs (common in PDF copy-paste,
# e.g. \u2f8f '⾏' -> \u884c '行') without altering fullwidth punctuation.
cjk_compat_pat = re.compile(r'[\u2e80-\u2eff\u2f00-\u2fdf\uf900-\ufaff]')

# Drop pinyin the model wrote in parentheses right after a Chinese run,
# e.g. 缴纳 (jiǎo luò) / 可以确保" (kěyǐ queren) / 和 (hé)
strip_pat = re.compile(
    r'([\u3400-\u4dbf\u4e00-\u9fff]+)["\'\u201d\u2019]?\s*'
    r'\(([a-z\u00e0-\u024f\u0300-\u036f\u1e00-\u1eff\s\'\-]+)\)'
)
# Inject pypinyin into Chinese runs not already followed by a bracket.
inject_pat = re.compile(r'[\u3400-\u4dbf\u4e00-\u9fff]+(?![\u3400-\u4dbf\u4e00-\u9fff])(?!\s*[（(])')

def process(text):
    text = cjk_compat_pat.sub(lambda m: unicodedata.normalize('NFKC', m.group(0)), text)
    text = strip_pat.sub(r'\1', text)
    text = inject_pat.sub(repl, text)
    return text

for line in sys.stdin:
    line = line.rstrip('\n')
    if not line:
        continue
    try:
        text = json.loads(line)
    except Exception:
        continue
    sys.stdout.write(json.dumps(process(text), ensure_ascii=False) + '\n')
    sys.stdout.flush()
"#;

fn run_pypinyin(text: &str) -> Result<String, Error> {
    #[cfg(target_os = "windows")]
    let mut cmd = Command::new("python");
    #[cfg(target_os = "windows")]
    let cmd = cmd.creation_flags(0x08000000);
    #[cfg(not(target_os = "windows"))]
    let mut cmd = Command::new("python");

    let mut child = cmd
        .arg("-u")
        .arg("-c")
        .arg(PY_SCRIPT)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()?;

    let line = serde_json::to_string(text)?;
    if let Some(mut stdin) = child.stdin.take() {
        stdin.write_all(line.as_bytes())?;
        stdin.write_all(b"\n")?;
        stdin.flush()?;
    }

    let mut resp = String::new();
    if let Some(stdout) = child.stdout.take() {
        let n = BufReader::new(stdout).read_line(&mut resp)?;
        if n == 0 {
            let _ = child.kill();
            return Err(Error::Error("pypinyin worker closed the stream".into()));
        }
    }

    let _ = child.kill();

    Ok(serde_json::from_str(resp.trim())?)
}

#[tauri::command]
pub fn gen_pinyin(text: String) -> Result<String, Error> {
    let (tx, rx) = mpsc::channel();
    thread::spawn(move || {
        let result = run_pypinyin(&text).map_err(|e| e.to_string());
        let _ = tx.send(result);
    });

    match rx.recv_timeout(Duration::from_secs(5)) {
        Ok(Ok(text)) => Ok(text),
        Ok(Err(e)) => Err(Error::Error(e.into())),
        Err(_) => Err(Error::Error("pypinyin timeout".into())),
    }
}