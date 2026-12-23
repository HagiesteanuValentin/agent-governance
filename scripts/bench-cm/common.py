"""Shared helpers for bench-cm scripts: tasks.json, arms per role, paths."""
import json, os

H = os.path.expanduser("~")
REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
W = f"{H}/workflow/proiecte"
EXP = f"{H}/workflow/experimente/bench-cm"
CELLS_ROOT = f"{H}/workflow/experimente"
TASKS = f"{REPO}/docs/dosar/bench-cm/tasks.json"
RUNS = int(os.environ.get("RUNS", "3"))
ARMS_BY_ROLE = {
    "complex": os.environ.get("ARMS_COMPLEX", "cm-o55-medium cm-o56-medium cm-s56-medium").split(),
    "max": os.environ.get("ARMS_MAX", "cm-o55-high cm-o56-high").split(),
}


def load_tasks(path, only=None):
    data = json.load(open(path))
    tasks = data["tasks"] if isinstance(data, dict) else data
    ok = [t for t in tasks if t.get("status") == "ok"]
    return [t for t in ok if not only or t["id"] == only]


def cells_of(task):
    return [f"cell-{a}" for a in ARMS_BY_ROLE[task["rol"]]]


def task_name(task):
    return f"bench-cm-{task['id']}"


def abspath(p, root=REPO):
    return p if not p or os.path.isabs(p) else os.path.join(root, p)


def mama_of(task, w=W):
    return abspath(task["mama"], w)


def verify_of(task):
    return abspath(task.get("verify") or f"scripts/bench-cm/verify-{task['id']}.sh")


def launch_log(task, cells_root=CELLS_ROOT):
    n = task_name(task)
    return f"{cells_root}/{n}/launch-log-{n}.md"


def worktree(task, cell, run, cells_root=CELLS_ROOT):
    return f"{cells_root}/{task_name(task)}/{cell}-{run}"


def agent_model(agents_dir, cell):
    try:
        for line in open(f"{agents_dir}/{cell}.md"):
            if line.startswith("model:"):
                return line.split(":", 1)[1].strip()
    except OSError:
        return None
    return None
