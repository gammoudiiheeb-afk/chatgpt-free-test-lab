"""Verify this documentation refresh leaves the accepted runtime and assets byte-identical."""
import json
from pathlib import Path
import re
import subprocess
import sys

BASE = "9ec8daad7ccbc32e1417999eeb7f0769754f7874"
ROOT = Path(__file__).resolve().parents[1]
APPROVED_ROOT_CHANGES = {
    "README.md", "docs/AITRENDS_REMOTE_DEVELOPMENT.md",
    ".github/workflows/aitrends-docs-cleanup.yml", "scripts/check_docs_cleanup.py", "scripts/aitrends_docs_ci.py",
}


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT, text=True, encoding="utf-8")


def check_links(paths):
    count = 0
    for rel in paths:
        source = ROOT / rel
        for target in re.findall(r"\[[^\]\n]+\]\(([^\s)]+)\)", source.read_text("utf-8")):
            if re.match(r"^[a-z]+:", target, re.I):
                continue
            name, _, anchor = target.partition("#")
            dest = (source.parent / name).resolve() if name else source
            assert dest.is_relative_to(ROOT) and dest.exists(), f"Broken link in {rel}: {target}"
            if anchor and dest.suffix == ".md":
                headings = re.findall(r"^#{1,6}\s+(.+)$", dest.read_text("utf-8"), re.M)
                slugs = [re.sub(r"[^\w\s-]", "", h.lower()).replace(" ", "-") for h in headings]
                assert anchor in slugs, f"Broken section in {rel}: {target}"
            count += 1
    return count


def main():
    base = sys.argv[1] if len(sys.argv) > 1 else BASE
    changes = git("diff", "--name-only", base, "HEAD").splitlines()
    assert changes, "No changes"
    for p in changes:
        docs = p.startswith("plugin/") and p.endswith(".md") and "/kit/" not in p
        assert docs or p in APPROVED_ROOT_CHANGES, f"Unauthorized runtime or project change: {p}"
    assert git("rev-parse", f"{base}:plugin/skills/make-2d-video/kit") == git(
        "rev-parse", "HEAD:plugin/skills/make-2d-video/kit"), "Bundled kit must be byte-identical"
    assert git("rev-parse", f"{base}:plugin/.claude-plugin") == git(
        "rev-parse", "HEAD:plugin/.claude-plugin"), "Runtime identity changed"
    paths = [p for p in changes if p.endswith(".md")]
    assert all((ROOT / p).is_file() for p in paths), "Documentation files were deleted"
    scripts = [p.relative_to(ROOT).as_posix() for p in (ROOT / "plugin/skills").glob("*/SKILL.md")]
    def words(s):
        return len(s.split())
    before = sum(words(git("show",f"{base}:{p}")) for p in scripts)
    after = sum(words((ROOT / p).read_text("utf-8")) for p in scripts)
    assert after < before, "Entry-point instructions did not get shorter"
    install = (ROOT / "plugin/skills/make-2d-video/references/install.md").read_text("utf-8")
    assert "PASS matching the bundled release manifest" in install, "Install release source not clear"
    print(json.dumps({"status":"PASS","baseline":base,"runtime_kit":"byte-identical",
                      "plugin_manifest":"byte-identical","updated_documents":len(paths),
                      "verified_local_links":check_links(paths),"skill_words_before":before,
                      "skill_words_after":after},indent=2))


if __name__ == "__main__":
    main()
