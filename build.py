from pathlib import Path

ROOT = Path(__file__).parent
OUTPUT = ROOT / "standup-timer.html"

template = (ROOT / "index.html").read_text()
styles = (ROOT / "styles.css").read_text().rstrip()
script = (ROOT / "app.js").read_text().rstrip()

stylesheet_tag = '  <link rel="stylesheet" href="styles.css">'
script_tag = '  <script src="app.js"></script>'

if template.count(stylesheet_tag) != 1 or template.count(script_tag) != 1:
    raise RuntimeError("Expected asset tags were not found exactly once in index.html")

compiled = template.replace(stylesheet_tag, f"  <style>\n{styles}\n  </style>")
compiled = compiled.replace(script_tag, f"  <script>\n{script}\n  </script>")
OUTPUT.write_text(compiled)
