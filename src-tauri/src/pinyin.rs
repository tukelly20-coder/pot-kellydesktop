use crate::error::Error;
#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;
use std::io::Write;
use std::process::{Command, Stdio};

const PY_SCRIPT: &str = r#"
import sys, re
try:
    sys.stdin.reconfigure(encoding='utf-8')
    sys.stdout.reconfigure(encoding='utf-8')
except Exception:
    pass
from pypinyin import pinyin, Style

text = sys.stdin.read()

def repl(m):
    run = m.group(0)
    py = pinyin(run, style=Style.TONE)
    flat = ' '.join(item[0] for item in py)
    return run + ' ([' + flat + '])'

# Match a full run of CJK ideographs that is NOT already followed by a
# bracketed pronunciation (full-width or half-width parenthesis).
result = re.sub(r'[\u4e00-\u9fff]+(?![\u4e00-\u9fff])(?!\s*[（(])', repl, text)
sys.stdout.write(result)
"#;

#[tauri::command]
pub fn gen_pinyin(text: String) -> Result<String, Error> {
    #[cfg(target_os = "windows")]
    let mut cmd = Command::new("python");
    #[cfg(target_os = "windows")]
    let cmd = cmd.creation_flags(0x08000000);
    #[cfg(not(target_os = "windows"))]
    let mut cmd = Command::new("python");

    let mut child = cmd
        .arg("-c")
        .arg(PY_SCRIPT)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()?;

    child
        .stdin
        .take()
        .unwrap()
        .write_all(text.as_bytes())?;

    let output = child.wait_with_output()?;

    if !output.status.success() {
        return Err(Error::Error(
            String::from_utf8_lossy(&output.stderr).to_string().into(),
        ));
    }

    Ok(String::from_utf8_lossy(&output.stdout).to_string())
}