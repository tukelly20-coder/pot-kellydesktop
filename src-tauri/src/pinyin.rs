use crate::error::Error;
#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;
use std::io::{BufRead, BufReader, Write};
use std::process::{ChildStdin, ChildStdout, Command, Stdio};
use std::sync::Mutex;

// Long-lived Python worker: reads one JSON-encoded string per line from stdin,
// writes one JSON-encoded result per line to stdout. Keeping the process warm
// avoids the ~300ms pypinyin import cost on every call, so the frontend can
// render pinyin in real time while the model is still streaming.
const PY_SCRIPT: &str = r#"
import sys, json, re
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
    return run + ' ([' + flat + '])'

pat = re.compile(r'[\u4e00-\u9fff]+(?![\u4e00-\u9fff])(?!\s*[（(])')

for line in sys.stdin:
    line = line.rstrip('\n')
    if not line:
        continue
    try:
        text = json.loads(line)
    except Exception:
        continue
    result = pat.sub(repl, text)
    sys.stdout.write(json.dumps(result, ensure_ascii=False) + '\n')
    sys.stdout.flush()
"#;

struct Worker {
    stdin: ChildStdin,
    stdout: BufReader<ChildStdout>,
}

impl Worker {
    fn spawn() -> Result<Self, Error> {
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

        let stdin = child.stdin.take().unwrap();
        let stdout = BufReader::new(child.stdout.take().unwrap());

        Ok(Self { stdin, stdout })
    }
}

static WORKER: Mutex<Option<Worker>> = Mutex::new(None);

#[tauri::command]
pub fn gen_pinyin(text: String) -> Result<String, Error> {
    let mut guard = WORKER.lock().unwrap();

    let result = (|| -> Result<String, Error> {
        if guard.is_none() {
            *guard = Some(Worker::spawn()?);
        }
        let worker = guard.as_mut().unwrap();

        let line = serde_json::to_string(&text)?;
        worker.stdin.write_all(line.as_bytes())?;
        worker.stdin.write_all(b"\n")?;
        worker.stdin.flush()?;

        let mut resp = String::new();
        let n = worker.stdout.read_line(&mut resp)?;
        if n == 0 {
            return Err(Error::Error("pypinyin worker closed the stream".into()));
        }

        Ok(serde_json::from_str(resp.trim())?)
    })();

    // Respawn on any failure so a broken worker never blocks future calls.
    if result.is_err() {
        *guard = None;
    }

    result
}