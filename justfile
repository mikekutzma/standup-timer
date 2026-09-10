default: build

build:
    uv run python build.py

test:
    node --test tests/*.test.cjs

serve: build
    uv run python -m http.server 8000

upload bucket: build
    npx --yes wrangler@4 r2 object put "{{bucket}}/standup-timer.html" --file=standup-timer.html --content-type=text/html --remote
