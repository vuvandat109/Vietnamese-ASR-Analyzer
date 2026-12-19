"""Assemble the Render Docker context without copying private model files."""
from pathlib import Path
from shutil import copyfile
from tempfile import mkdtemp

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
OVERLAY = HERE / "render"


def prepare():
    files = (OVERLAY / "files.txt").read_text(encoding="utf-8").splitlines()
    files.extend([".dockerignore", "Dockerfile", "requirements.txt", "render.yaml",
                  "tests/test_segments.py"])
    output = Path(mkdtemp(prefix=".render-build-", dir=HERE))
    for name in files:
        rel = Path(name)
        if rel.anchor or ".." in rel.parts or not name:
            raise ValueError(f"Invalid path: {name!r}")
        source = OVERLAY / rel
        if not source.is_file():
            source = ROOT / rel
        target = output / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        copyfile(source, target)
    return output


if __name__ == "__main__":
    print(prepare())
