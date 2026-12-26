"""Resolve only overlapping, strictly additive TypeScript named imports."""
from pathlib import Path
import re
import subprocess


def resolve(text):
    lines = text.splitlines(keepends=True)
    markers = [i for i, line in enumerate(lines)
               if line.startswith(("<<<<<<< ", "||||||| ", "=======", ">>>>>>> "))]
    if len(markers) != 4:
        return None
    start, base, middle, end = markers
    if not (lines[start].startswith("<<<<<<< ") and lines[base].startswith("||||||| ")
            and middle == base + 1 and lines[middle] == "=======\n"
            and lines[end].startswith(">>>>>>> ")):
        return None
    # The diff3 base must be empty. Never infer intent for removals or replacements.
    ours, theirs = lines[start + 1:base], lines[middle + 1:end]
    small, large = sorted((ours, theirs), key=len)
    if not small or not set(small) < set(large) or len(set(small)) != len(small):
        return None

    def binding(line):
        return re.fullmatch(r"  [$A-Za-z_][$\w]*,\n", line)

    left, right = start, end + 1
    while left and binding(lines[left - 1]):
        left -= 1
    while right < len(lines) and binding(lines[right]):
        right += 1
    if not left or lines[left - 1] != "import {\n" or right == len(lines):
        return None
    if not re.fullmatch(r'} from "[./@\w-]+";\n', lines[right]):
        return None
    block = lines[left:start] + large + lines[end + 1:right]
    if not all(map(binding, block)) or len(set(block)) != len(block):
        return None
    return "".join(lines[:start] + large + lines[end + 1:])


if __name__ == "__main__":
    paths = subprocess.check_output(["git", "diff", "--name-only", "--diff-filter=U", "-z"])
    for name in paths.decode().split("\0"):
        path = Path(name)
        if not name.startswith("packages/") or path.suffix != ".ts" or path.is_symlink() or not path.is_file():
            continue
        text = path.read_bytes().decode()
        result = resolve(text)
        if result is not None:
            path.write_bytes(result.encode())
            subprocess.run(["git", "add", "--", name], check=True)
            print(f"Resolved additive named imports in {name}")
