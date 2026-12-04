"""Pure dataset admission and generated SQL payloads; no custody, services or network."""
from __future__ import annotations
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import uuid

REPO = Path(__file__).resolve().parents[2]
HERE = REPO / "sample-data/expanded-v1"

class Refused(Exception):
    """Deliberate fail-closed refusal; text must contain no secret or response body."""


def uid(key: str, dataset: str = "expanded-v1") -> str:
    return str(uuid.uuid5(uuid.NAMESPACE_URL, "https://codemastery.test/" + dataset + "/" + key))


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def read_json(path: Path):
    def unique(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise Refused("Dataset JSON repeats an object key.")
            result[key] = value
        return result

    def invalid_constant(value):
        raise Refused("Dataset JSON contains a non-finite number.")

    try:
        return json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=unique,
                          parse_constant=invalid_constant)
    except (OSError, UnicodeError, ValueError, RecursionError):
        raise Refused("Dataset JSON is unavailable or malformed.") from None


def asset(path: str) -> bytes:
    if (not isinstance(path, str) or "\\" in path or "\x00" in path
            or PurePosixPath(path).is_absolute() or ".." in PurePosixPath(path).parts
            or not path.startswith("sample-data/")):
        raise Refused("Resource must be a canonical repository-relative sample-data path.")
    candidate = REPO / path
    if not candidate.resolve().is_relative_to(REPO / "sample-data"):
        raise Refused("Resource escapes sample-data.")
    if any(component.is_symlink() for component in [candidate, *candidate.parents] if component != REPO.parent):
        raise Refused("A resource path follows a symlink.")
    try:
        if not candidate.is_file():
            raise Refused("A resource is not an ordinary file.")
        return candidate.read_bytes()
    except OSError:
        raise Refused("A retained resource is unavailable.") from None


def resource_rows(manifest):
    if isinstance(manifest, list):
        return manifest
    if isinstance(manifest.get("resources"), list):
        return manifest["resources"]
    return [row for key in ("markdown", "pdfs", "videos", "licenses", "adaptations") for row in manifest.get(key, [])]


def verified_asset(path, expected_sha256):
    """Hash the captured bytes that the caller will actually persist or upload."""
    raw = asset(path)
    if (not isinstance(expected_sha256, str) or not re.fullmatch(r"[0-9a-f]{64}", expected_sha256)
            or digest(raw) != expected_sha256):
        raise Refused("Resource bytes changed or lack a pinned checksum; refusing this payload.")
    return raw


def build_payload(catalogue, questions, hashes, deadlines, resources=None):
    """Map the audited manifest onto existing physical columns, without derived outcomes."""
    if resources is None:
        resources = resource_rows(read_json(HERE / "resources.json"))
    content_hashes = {row["path"]: row["sha256"] for row in resources if row.get("path")}
    tables = {name: [] for name in ("users", "courses", "chapters", "lessons", "learning_materials",
                                    "skills", "skill_prerequisites", "lesson_skills", "questions", "quizzes",
                                    "quiz_questions", "assignments")}
    for account in catalogue["accounts"]:
        tables["users"].append({"id": uid(account["key"]), "email": account["email"],
                                "display_name": account["display_name"], "role": account["role"],
                                "account_status": account["account_status"], "password_hash": hashes[account["key"]]})
    for course in catalogue["courses"]:
        course_id = uid(course["key"])
        tables["courses"].append({"id": course_id, "instructor_id": uid(course["instructor"]),
                                  **{key: course.get(key) for key in ("title", "description", "prerequisite_description",
                                                                    "publication_status", "adaptive_enabled")},
                                  "adaptive_settings": catalogue["policy"] if course["publication_status"] == "published" else None})
        for chapter_position, chapter in enumerate(course["chapters"], 1):
            tables["chapters"].append({"id": uid(chapter["key"]), "course_id": course_id,
                                       "title": chapter["title"], "position": chapter_position})
            for lesson_position, lesson in enumerate(chapter["lessons"], 1):
                markdown = verified_asset(lesson["content_path"], content_hashes.get(lesson["content_path"])).decode("utf-8")
                published = lesson.get("publication_status", course["publication_status"])
                tables["lessons"].append({"id": uid(lesson["key"]), "chapter_id": uid(chapter["key"]),
                                          "title": lesson["title"], "position": lesson_position,
                                          "content_markdown": markdown, "publication_status": published})
                tables["learning_materials"].append({"id": uid(lesson["key"] + "/material/text"),
                    "lesson_id": uid(lesson["key"]), "title": lesson["title"] + " — reading",
                    "material_type": "text", "publication_status": published, "text_content": markdown,
                    "object_key": None, "original_filename": None, "external_video_url": None})
                for skill in lesson.get("skills", []):
                    tables["lesson_skills"].append({"id": uid(lesson["key"] + "/mapping/" + skill),
                                                     "lesson_id": uid(lesson["key"]), "skill_id": uid(skill)})
        for skill in course["skills"]:
            tables["skills"].append({"id": uid(skill["key"]), "course_id": course_id,
                                     "name": skill["name"], "description": skill.get("description")})
            for prerequisite in skill.get("prerequisites", []):
                tables["skill_prerequisites"].append({"id": uid(skill["key"] + "/prerequisite/" + prerequisite),
                    "course_id": course_id, "skill_id": uid(skill["key"]), "prerequisite_skill_id": uid(prerequisite)})
        for quiz in course["quizzes"]:
            tables["quizzes"].append({"id": uid(quiz["key"]), "course_id": course_id,
                **{key: quiz[key] for key in ("title", "kind", "time_limit_seconds", "publication_status")}})
            for position, question in enumerate(quiz["questions"], 1):
                tables["quiz_questions"].append({"id": uid(quiz["key"] + "/member/" + str(position)),
                    "quiz_id": uid(quiz["key"]), "question_id": uid(question), "position": position})
        for assignment in course["assignments"]:
            tables["assignments"].append({"id": uid(assignment["key"]), "course_id": course_id,
                "lesson_id": uid(assignment["lesson"]) if assignment.get("lesson") else None,
                **{key: assignment[key] for key in ("title", "instructions", "publication_status")},
                "deadline_at": deadlines[assignment["key"]]})
    for question in questions["questions"]:
        tables["questions"].append({"id": uid(question["key"]), "skill_id": uid(question["skill"]),
            **{key: question[key] for key in ("prompt", "kind", "difficulty", "options", "correct_options")}})
    return tables


def validate_resources(rows):
    identities = set()
    for row in rows:
        if not isinstance(row, dict):
            raise Refused("Resource record must be an object.")
        identity = row.get("id")
        if not isinstance(identity, str) or not identity or identity in identities:
            raise Refused("Resource identity is missing or repeated.")
        identities.add(identity)
        for path_key, hash_key in (("path", "sha256"), ("sourcePath", "sourceSha256")):
            if row.get(path_key):
                raw = asset(row[path_key])
                if not re.fullmatch(r"[0-9a-f]{64}", row.get(hash_key, "")) or digest(raw) != row[hash_key]:
                    raise Refused("Curated resource integrity check failed: " + identity)
                if path_key == "path" and "bytes" in row and row["bytes"] != len(raw):
                    raise Refused("Curated resource byte count differs: " + identity)


def preflight(catalogue, bank, resources):
    """Bounded manifest admission before a disposable service is created or seeded."""
    try:
        if (catalogue["schemaVersion"] != 1 or bank["schemaVersion"] != 1
                or catalogue["dataset"] != "expanded-v1" or bank["dataset"] != "expanded-v1"
                or catalogue["namespace"] != "https://codemastery.test/expanded-v1/"):
            raise Refused("Unsupported dataset schema, identity or namespace.")
        accounts = catalogue["accounts"]
        courses = catalogue["courses"]
        questions = bank["questions"]
        policy = catalogue["policy"]
        if policy != {"weak": {"numerator": 1, "denominator": 2},
                      "mastered": {"numerator": 4, "denominator": 5}, "minimumQuestionsPerSkill": 6}:
            raise Refused("Expanded dataset policy differs from its bounded CT15 authorization.")
        known_accounts = {row["key"]: row for row in accounts}
        if len(known_accounts) != len(accounts) or len({row["email"] for row in accounts}) != len(accounts):
            raise Refused("Duplicate synthetic account identity.")
        for account in accounts:
            if (not re.fullmatch(r"[a-z0-9][a-z0-9.+_-]*@example[.]test", account["email"])
                    or account["role"] not in ("learner", "instructor")
                    or account["account_status"] not in ("active", "locked")):
                raise Refused("Account identity, role or status violates the expanded contract.")
        if (sum(row["role"] == "learner" for row in accounts) < 60
                or sum(row["role"] == "instructor" for row in accounts) < 6):
            raise Refused("Expanded account delivery floors are not satisfied.")
        published = [course for course in courses if course["publication_status"] == "published"]
        if (len(published) < 20 or len(courses) - len(published) < 4
                or sum(course["adaptive_enabled"] for course in published) < 8
                or sum(not course["adaptive_enabled"] for course in published) < 12
                or {course["language"] for course in published} != {"python", "c", "cpp", "java", "javascript", "typescript", "csharp", "sql"}):
            raise Refused("Course, language or adaptive showcase floors are not satisfied.")
        if len({course["title"] for course in courses}) != len(courses):
            raise Refused("Course catalogue contains repeated titles.")
        if (sum(len(course["chapters"]) for course in published) < 60
                or sum(len(course["skills"]) for course in courses) < 100 or len(questions) < 600
                or sum(len(course["quizzes"]) for course in courses) < 100
                or sum(len(course["assignments"]) for course in courses) < 20):
            raise Refused("Curriculum or assessment delivery floors are not satisfied.")
        all_skills = {skill["key"] for course in courses for skill in course["skills"]}
        coverage = {key: 0 for key in all_skills}
        difficulties = {key: set() for key in all_skills}
        question_map = {}
        prompts = set()
        for question in questions:
            mask, options = question["correct_options"], question["options"]
            normalized = re.sub(r"\s+", " ", question["prompt"].strip().lower())
            if (question["key"] in question_map or normalized in prompts or len(normalized) < 20
                    or question["skill"] not in all_skills or question["kind"] not in ("single_choice", "multiple_choice", "true_false")
                    or question["difficulty"] not in ("easy", "medium", "hard") or not question["explanation"].strip()
                    or len(options) < 2 or len(options) != len(set(options)) or len(mask) != len(options)
                    or any(type(value) is not bool for value in mask) or not 0 < sum(mask) < len(mask)
                    or question["kind"] != "multiple_choice" and sum(mask) != 1
                    or question["kind"] == "true_false" and options != ["True", "False"]):
                raise Refused("Question identity, provenance-free original answer shape or coverage is invalid.")
            question_map[question["key"]] = question
            prompts.add(normalized)
            coverage[question["skill"]] += 1
            difficulties[question["skill"]].add(question["difficulty"])
        all_keys = list(known_accounts)
        rendered_hashes = set()
        published_lessons = 0
        videos_used, pdfs_used = set(), set()
        validate_resources(resources)
        resource_map = {row["id"]: row for row in resources}
        source_ids = {row["id"] for row in resources if row.get("path", "").startswith(
            "sample-data/materials/expanded-v1/markdown/")}
        declared_paths = {row["path"] for row in resources if row.get("path")}
        for course in courses:
            all_keys.append(course["key"])
            if course["publication_status"] not in ("published", "hidden") or type(course["adaptive_enabled"]) is not bool:
                raise Refused("Course lifecycle shape is invalid.")
            if known_accounts[course["instructor"]]["role"] != "instructor":
                raise Refused("Course ownership does not reference an Instructor.")
            skills = {skill["key"]: skill for skill in course["skills"]}
            if len(skills) != len(course["skills"]):
                raise Refused("Duplicate Course skill.")
            complete, active = set(), set()

            def visit(key):
                if key not in skills or key in active:
                    raise Refused("Skill prerequisites are foreign or cyclic.")
                if key not in complete:
                    active.add(key)
                    for parent in skills[key]["prerequisites"]:
                        visit(parent)
                    active.remove(key)
                    complete.add(key)

            for skill in skills:
                visit(skill)
                if coverage[skill] < policy["minimumQuestionsPerSkill"]:
                    raise Refused("Course skill lacks the selected readiness question coverage.")
                if difficulties[skill] != {"easy", "medium", "hard"}:
                    raise Refused("Course skill lacks the showcase difficulty coverage.")
            all_keys.extend(skills)
            if course["publication_status"] == "published" and {
                    key for chapter in course["chapters"] for lesson in chapter["lessons"]
                    for key in lesson["skills"]} != set(skills):
                raise Refused("Published Course has unmapped Skills.")
            for chapter in course["chapters"]:
                all_keys.append(chapter["key"])
                for lesson in chapter["lessons"]:
                    all_keys.append(lesson["key"])
                    if not set(lesson["skills"]).issubset(skills):
                        raise Refused("Lesson mapping references a foreign skill.")
                    if (lesson["content_path"] not in declared_paths or not lesson["sources"]
                            or any(row["resource"] not in source_ids for row in lesson["sources"])):
                        raise Refused("Lesson content or provenance is outside its resource manifest.")
                    markdown = asset(lesson["content_path"]).decode("utf-8")
                    published_lesson = course["publication_status"] == "published" and lesson["publication_status"] == "published"
                    if published_lesson:
                        published_lessons += 1
                        text = markdown.split("## Source and license")[0]
                        if (len(re.findall(r"\w+", text)) <= 75 or "## Source and license" not in markdown
                                or markdown.count("```") % 2 or digest(markdown.encode()) in rendered_hashes
                                or course["adaptive_enabled"] and not lesson["skills"]):
                            raise Refused("Published Lesson content, attribution or adaptive mapping is incomplete.")
                        outside_code = "\n".join(markdown.split("```")[::2])
                        if re.search(r"(?i)<script\b|\]\(\s*javascript:|<iframe\b|<object\b|<embed\b", outside_code):
                            raise Refused("Published Markdown contains unsafe unsupported markup.")
                        rendered_hashes.add(digest(markdown.encode()))
                    for resource_id in lesson.get("videos", []):
                        row = resource_map[resource_id]
                        verification = row["verification"]
                        if (not re.fullmatch(r"[A-Za-z0-9_-]{11}", resource_id)
                                or row["embedUrl"] != "https://www.youtube-nocookie.com/embed/" + resource_id
                                or not verification.get("watchPlayableInEmbed")
                                or verification.get("watchPlayabilityStatus") != "OK"):
                            raise Refused("An assigned video lacks recorded embed admission evidence.")
                        videos_used.add(resource_id)
                    for resource_id in lesson.get("pdfs", []):
                        row = resource_map[resource_id]
                        if not asset(row["path"]).startswith(b"%PDF-") or row.get("pages", 0) < 1:
                            raise Refused("An assigned PDF lacks its validated document inventory.")
                        pdfs_used.add(resource_id)
            for quiz in course["quizzes"]:
                all_keys.append(quiz["key"])
                members = quiz["questions"]
                if (quiz["kind"] not in ("diagnostic", "practice", "test") or quiz["time_limit_seconds"] < 1
                        or type(quiz["time_limit_seconds"]) is not int or quiz["time_limit_seconds"] > 7200
                        or quiz["publication_status"] not in ("published", "hidden")
                        or len(members) < 2 or len(set(members)) != len(members)
                        or any(question_map[key]["skill"] not in skills for key in members)):
                    raise Refused("Quiz eligibility or membership is invalid.")
            lesson_keys = {lesson["key"] for chapter in course["chapters"] for lesson in chapter["lessons"]}
            for assignment in course["assignments"]:
                if assignment.get("lesson") and assignment["lesson"] not in lesson_keys:
                    raise Refused("Assignment references a foreign Lesson.")
                if assignment["publication_status"] not in ("published", "hidden"):
                    raise Refused("Assignment lifecycle is invalid.")
                all_keys.append(assignment["key"])
        all_keys.extend(question_map)
        if len(set(all_keys)) != len(all_keys):
            raise Refused("A deterministic logical identity is reused.")
        if published_lessons < 160 or len(videos_used) < 24 or len(pdfs_used) < 16:
            raise Refused("Published content or verified assigned media delivery floors are not satisfied.")
        validate_resources(resources)
    except Refused:
        raise
    except (KeyError, TypeError, ValueError, RecursionError):
        raise Refused("Expanded manifest schema or references are malformed; no target writes occurred.") from None



def load_profile(name: str):
    """Resolve the small, versioned dependency chain; never discover executable SQL by glob."""
    try:
        registry = read_json(REPO / "sample-data/profiles.json")
        if registry["schemaVersion"] != 1:
            raise Refused("Unsupported profile registry schema.")
        profiles = {row["id"]: row for row in registry["profiles"]}
        if (len(profiles) != len(registry["profiles"]) or set(profiles) !=
                {"interim-v1", "final-v1", "expanded-v1"} or name not in profiles):
            raise Refused("Unknown or duplicate dataset profile.")
        seen, ordered = set(), []

        def visit(selected):
            if selected not in profiles or selected in seen:
                raise Refused("Profile dependency is missing or cyclic.")
            seen.add(selected)
            row = profiles[selected]
            if row["extends"] is not None:
                visit(row["extends"])
            ordered.append(row)

        visit(name)
        expected_chain = {"interim-v1": ["interim-v1"], "final-v1": ["interim-v1", "final-v1"],
                          "expanded-v1": ["interim-v1", "final-v1", "expanded-v1"]}[name]
        if [row["id"] for row in ordered] != expected_chain:
            raise Refused("Profile composition differs from the approved baseline chain.")
        seeds = [path for row in ordered for path in row["seeds"]]
        accounts = [account for row in ordered for account in row["accounts"]]
        expected_seeds = [row["path"] for row in registry["baselineFiles"] if row["path"].startswith("sample-data/seed/")]
        expected_accounts = ["instructor", "learner"] + ([] if name == "interim-v1" else ["admin", "p1", "p2", "p3"])
        if (seeds != expected_seeds[:2 if name == "interim-v1" else 5]
                or len(set(seeds)) != len(seeds) or accounts != expected_accounts):
            raise Refused("Profile seed order or account selection violates its contract.")
        counts = profiles[name]["counts"]
        tables = {"users", "courses", "chapters", "lessons", "learning_materials", "skills",
                  "skill_prerequisites", "lesson_skills", "questions", "quizzes", "quiz_questions",
                  "assignments", "enrollments", "attempts", "learner_skill_masteries", "lesson_progress",
                  "path_recommendations", "submissions"}
        if name != "expanded-v1" and (not isinstance(counts, dict) or set(counts) != tables
                or any(type(value) is not int or value < 0 for value in counts.values())):
            raise Refused("Baseline readback inventory is invalid.")
        seed_hashes = {row["path"]: row["sha256"] for row in registry["baselineFiles"]
                       if row["path"] in seeds}
        return {"id": name, "composition": expected_chain, "seeds": seeds, "accounts": accounts,
                "seed_sha256": seed_hashes,
                "counts": profiles[name]["counts"]}
    except Refused:
        raise
    except (KeyError, TypeError, ValueError, RecursionError):
        raise Refused("Profile registry is malformed.") from None


def validate_profile(name: str):
    """No environment writes, network access, credentials or Docker required."""
    profile = load_profile(name)
    registry = read_json(REPO / "sample-data/profiles.json")
    for row in registry["baselineFiles"]:
        if digest(asset(row["path"])) != row["sha256"]:
            raise Refused("Protected baseline bytes differ from the profile registry.")
    catalogue, bank, rows = {"accounts": [], "courses": []}, {}, []
    if name == "expanded-v1":
        catalogue, bank = read_json(HERE / "catalogue.json"), read_json(HERE / "questions.json")
        manifest = read_json(HERE / "resources.json")
        if manifest.get("schemaVersion") != 1 or manifest.get("dataset") != name:
            raise Refused("Unsupported resource manifest schema or dataset.")
        rows = resource_rows(manifest)
        declared = {row[key] for row in rows for key in ("path", "sourcePath") if row.get(key)}
        retained = {path.relative_to(REPO).as_posix() for path in
                    (REPO / "sample-data/materials/expanded-v1").rglob("*") if path.is_file()}
        if retained != declared:
            raise Refused("Retained educational inventory differs from its exact resource manifest.")
        for category in ("markdown", "pdfs", "adaptations"):
            for row in manifest[category]:
                if any(not row.get(key) for key in ("sourceUrl", "license", "licenseUrl", "attribution")):
                    raise Refused("Educational resource provenance or license is incomplete.")
        preflight(catalogue, bank, rows)
    return profile, catalogue, bank, rows
