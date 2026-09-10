from pathlib import Path

ROOT = Path(__file__).parent
OUTPUT = ROOT / "standup-timer.html"

template = (ROOT / "index.html").read_text()
styles = (ROOT / "styles.css").read_text().rstrip()
stylesheet_tag = '  <link rel="stylesheet" href="styles.css">'

if template.count(stylesheet_tag) != 1:
    raise RuntimeError("Expected stylesheet tag exactly once in index.html")

compiled = template.replace(stylesheet_tag, f"  <style>\n{styles}\n  </style>")
for filename in ("timer-state.js", "collaboration.js", "app.js"):
    script_tag = f'  <script src="{filename}"></script>'
    if compiled.count(script_tag) != 1:
        raise RuntimeError(f"Expected script tag for {filename} exactly once")
    script = (ROOT / filename).read_text().rstrip()
    compiled = compiled.replace(script_tag, f"  <script>\n{script}\n  </script>")
OUTPUT.write_text(compiled)
