import { Box, SvgIcon } from '@mui/material';
import { radius, roles } from '../../app/theme/theme';
import pythonLogo from './course-logo-python.svg';
import typescriptLogo from './course-logo-typescript.svg';
import cLogo from './course-logo-c.svg';
import cppLogo from './course-logo-cpp.svg';
import csharpLogo from './course-logo-csharp.svg';
import javaLogo from './course-logo-java.svg';
import javascriptLogo from './course-logo-javascript.svg';
import sqlLogo from './course-logo-sql.svg';

/**
 * Course marks (DESIGN r37): approved official or explicitly attributed community artwork for the language a
 * course teaches, in one neutral container, sized optically rather than by the file's box.
 *
 * Artwork sources (unaltered geometry and source colours):
 * - Python: python-logo-only.svg from https://www.python.org/community/logos/. The file has no
 *   viewBox, so one equal to its own canvas was added to let an <img> scale it; nothing else changed.
 *   "Python" and the Python logos are trademarks or registered trademarks of the Python Software
 *   Foundation; used here only to name the language a course teaches (PSF Trademark Usage Policy).
 * - C: blue hexagonal Devicon community artwork, not an official language logo.
 *   https://github.com/devicons/devicon/blob/d98a72cb9a6d8e543ddbddc32bac231572349e96/icons/c/c-original.svg
 *   MIT, copyright (c) 2015 konpa; full notice retained in the SVG. MIT grants copyright
 *   rights, not third-party trademark rights; used only to identify course content.
 * - C++: Jeremy Kratz / Standard C++ Foundation, unchanged artwork from
 *   https://github.com/isocpp/logos/blob/64ef037049f87ac74875dbe72695e59118b52186/cpp_logo.svg
 *   https://isocpp.org/home/terms-of-use permits unaltered educational identification,
 *   without endorsement or incorporation into our brand.
 * - C#: unchanged large-C purple Microsoft mark, sourced from the 21 November 2022 SVG:
 *   https://commons.wikimedia.org/wiki/File:Logo_C_sharp.svg (permalink oldid=1265010073).
 *   The file page attributes Microsoft and identifies PD-textlogo copyright status; trademark rights
 *   remain separate. This is the Leader's specified academic-demo reference, not the different .NET icon.
 * - Java: classic red/blue coffee-cup artwork supplied by Devicon, with its MIT notice in the SVG:
 *   https://github.com/devicons/devicon/blob/d98a72cb9a6d8e543ddbddc32bac231572349e96/icons/java/java-original.svg
 *   Java and the coffee-cup mark are Oracle trademarks. Oracle's Java Branding and Licensing
 *   Guidelines v21 require a separate trademark license; none was established here. The Leader
 *   explicitly instructed academic-demo use of this reference; no academic exemption or vendor
 *   permission is claimed. Duke was evaluated but does not match the selected reference.
 * - JavaScript: byte-identical community js.svg by Christopher Williams and Manuel Strehl:
 *   https://github.com/voodootikigod/logo.js/blob/1544bdeed6d618a6cfe4f0650d04ab8d9cfa76d9/js.svg
 *   MIT; full copyright and permission notice retained inside the SVG. Not an official language logo.
 * - SQL: original SQL lettering/relational-table identifier created for CodeMastery with OpenAI Codex,
 *   under the repository MIT license. Not an official SQL logo or a database vendor's trademark.
 * - TypeScript: ts-logo-256.svg from the asset pack at https://www.typescriptlang.org/branding/
 *   (byte-identical). TypeScript is a trademark of Microsoft Corporation.
 *
 * The course API has no language field, so the language is read from what the course says about
 * itself: its title, else its description, and only when exactly one language is named. A course
 * that names no language, several languages, or one without an approved logo here gets the generic
 * course mark instead (one Deep Logo Blue programming glyph in the same neutral container); no logo is ever guessed.
 */
export type CourseLanguage = 'python' | 'typescript' | 'c' | 'cpp' | 'csharp' | 'java' | 'javascript' | 'sql';

interface LogoSpec {
    name: string;
    src: string;
    /** File width ÷ height. */
    aspect: number;
    /** Visible artwork inside the file, as fractions of its width and height (Python's file includes a soft shadow below). */
    art: { x: number; y: number; w: number; h: number };
    /** Longer side of the visible artwork as a fraction of the container: the per-logo optical size. */
    scale: number;
}

/** The one registry of course logos. Add a language here with its asset, source and optical scale. */
export const COURSE_LOGOS: Record<CourseLanguage, LogoSpec> = {
    // Open, two-colour interlocking shape: it reads light, so it may fill more of the container.
    // 0.66 also keeps the official soft shadow (below the visible artwork) inside the container.
    python: { name: 'Python', src: pythonLogo, aspect: 111.16136 / 134.66811, art: { x: 0, y: 0, w: 1, h: 0.8344 }, scale: 0.66 },
    // A solid filled square carries much more visual weight than an open shape of the same size.
    typescript: { name: 'TypeScript', src: typescriptLogo, aspect: 1, art: { x: 0, y: 0, w: 1, h: 1 }, scale: 0.56 },
    c: { name: 'C (Devicon community mark)', src: cLogo, aspect: 1, art: { x: 10 / 128, y: 2.2 / 128, w: 107.9 / 128, h: 123.6 / 128 }, scale: 0.66 },
    cpp: { name: 'C++', src: cppLogo, aspect: 306 / 344.35, art: { x: 0, y: 0, w: 1, h: 1 }, scale: 0.66 },
    csharp: { name: 'C#', src: csharpLogo, aspect: 256 / 288, art: { x: 0, y: 0, w: 255.582 / 256, h: 287.252625 / 288 }, scale: 0.66 },
    java: { name: 'Java (coffee-cup mark)', src: javaLogo, aspect: 1,
        art: { x: 17.969322 / 128, y: 1.587 / 128, w: 92.061684 / 128, h: 124.825562 / 128 }, scale: 0.66 },
    javascript: { name: 'JavaScript (community mark)', src: javascriptLogo, aspect: 1, art: { x: 0, y: 0, w: 1, h: 1 }, scale: 0.56 },
    sql: { name: 'SQL (original language identifier)', src: sqlLogo, aspect: 1, art: { x: 7 / 72, y: 16 / 72, w: 60 / 72, h: 48 / 72 }, scale: 0.66 },
};

// Recognized language names in a course title or description. Only names with an entry in
// COURSE_LOGOS resolve to a logo; the others still count, so "Python and Java" is ambiguous, not Python.
const PROGRAMMING_TOPIC = '(?:pointers?|memory(?:\\s+management)?|arrays?|strings?|functions?|structs?|unions?|enums?|types?|variables?|recursion|loops?|algorithms?|data\\s+structures|preprocessor|macros?|files?|input|output|concurrency|atomics?|threads?|systems?|embedded)';
const LANGUAGE_NAMES: { pattern: RegExp; id: CourseLanguage | null }[] = [
    { pattern: /\bpython\b/i, id: 'python' },
    { pattern: /\btypescript\b/i, id: 'typescript' },
    { pattern: /\bjavascript\b/i, id: 'javascript' }, { pattern: /\bjava\b/i, id: 'java' }, { pattern: /(?<![\w+#-])c\+\+(?![\w+])/i, id: 'cpp' },
    // Unrecognized C++ suffixes still constitute title evidence; never substitute a description's logo.
    { pattern: /(?<![\w+#-])c\+\+(?:\d[\w.]*|\+)(?![\w+])/i, id: null },
    { pattern: /(?<![\w+#-])c#(?![\w#])|\bc\s*sharp\b/i, id: 'csharp' },
    { pattern: /(?<![\w+#-])c#\d[\w.]*(?![\w#])/i, id: null },
    { pattern: /(?<![\w#-])sql(?![\w#+-])/i, id: 'sql' },
    // Product names and dialects are authoritative unsupported evidence, never inferred as standard SQL.
    { pattern: /\b(?:mysql|postgresql|sqlite|nosql|mssql|pl(?:\s*\/\s*|\s+)sql|t-sql|sql\s+server)\b|(?<!\w)sql-\d[\w.-]*/i, id: null },
    { pattern: /(?<![\w+#-])c(?:89|90|95|99|11|17|18|23)?(?![\w+#-]|\s+sharp\b)/i, id: 'c' },
    { pattern: /\bobjective[ -]c(?:\+\+)?\b/i, id: null },
    { pattern: /\b(?:kotlin|swift|ruby|php|rust|golang|scala|haskell|dart|perl|lua|matlab|fortran|cobol)\b/i, id: null },
];

// Fixed contextual scans avoid comparing every Go occurrence with every language occurrence in
// unbounded metadata. Compound contexts are explicit: "deeper into" remains ordinary English.
const GO_NAME = '(?<![\\w-])go(?![\\w-])';
const GO_COURSE_TERM = `(?:web\\s+development|(?:http|rest)\\s+apis?|programming|language|fundamentals|basics|essentials|tutorials?|development|course|${PROGRAMMING_TOPIC})`;
const GO_COURSE_SUFFIX = `\\s+(?:${GO_COURSE_TERM}\\b|for\\s+(?:[\\w+#]+\\s+)?(?:beginners|developers|programmers)\\b)`;
const LANGUAGE_REFERENCE = `(?:${LANGUAGE_NAMES.map(({ pattern }) => pattern.source).join('|')})`;
const LANGUAGE_CONNECTOR = `\\s*(?:(?:${GO_COURSE_TERM}|and|or)\\s+)*(?:[,/+&]|and|or|versus|vs\\.?|to)\\s*`;
const GO_CONTEXTS = [
    `^\\s*${GO_NAME}(?:\\s*$|\\s*[:—–]|\\s+-\\s+)`,
    `${GO_NAME}${GO_COURSE_SUFFIX}`,
    `\\b(?:in|with)\\s+${GO_NAME}|\\b(?:programming|coding|introduction|intro|learn|learning|modern|advanced)\\s+(?:(?:in|with|to)\\s+)?${GO_NAME}`,
    `${GO_NAME}${LANGUAGE_CONNECTOR}${LANGUAGE_REFERENCE}`,
    `${LANGUAGE_REFERENCE}${LANGUAGE_CONNECTOR}${GO_NAME}(?:\\s*(?:$|[:,;.!?)])|${GO_COURSE_SUFFIX})`,
].map(source => new RegExp(source, 'i'));

/** Go is also an English verb: require a language label, course context or an adjacent named-language list. */
function namesGo(text: string): boolean {
    return GO_CONTEXTS.some(pattern => pattern.test(text));
}

function languageIn(text: string | null | undefined): CourseLanguage | null | 'none' {
    if (!text) return 'none';
    const named = LANGUAGE_NAMES.filter(({ pattern }) => pattern.test(text));
    if (namesGo(text)) return null; // Named Go is unsupported, alone or alongside another language.
    if (named.length === 0) return 'none';
    // A lone letter in "Chapter C" or a grade is not reliable language metadata.
    if (named.length === 1 && named[0].id === 'c' && !namesC(text)) return null;
    return named.length === 1 ? named[0].id : null;
}

/** C labels, standard editions and programming topics distinguish the language from an alphabetic label. */
function namesC(text: string): boolean {
    if (/^\s*c(?:\s*$|\s*[:—–]|\s+-\s+)/i.test(text)
        || /\bc(?:89|90|95|99|11|17|18|23)\b/i.test(text)
        || /\b(?:ansi|iso)\s+c\b/i.test(text)) return true;
    if (/\bc\s+(?:programming|language|fundamentals|basics|for\b)|\b(?:programming|coding|introduction|intro|learn|learning|modern|advanced)\s+(?:(?:in|with|to)\s+)?c(?![\w+#-])/i.test(text)) return true;
    if (new RegExp(`^\\s*c\\s+${PROGRAMMING_TOPIC}\\b`, 'i').test(text)) return true;
    // Any later "in/with C" must follow the first topic too. Scan that suffix once instead
    // of retrying the entire remainder for every topic in a long course description.
    const topic = new RegExp(`\\b${PROGRAMMING_TOPIC}\\b`, 'i').exec(text);
    return topic !== null && /\b(?:in|with)\s+c(?![\w+#-])/i.test(text.slice(topic.index + topic[0].length));
}

/** The course's language when its own title (else description) names exactly one language with a logo. */
export function courseLanguage(course: { title: string; description?: string | null }): CourseLanguage | null {
    const fromTitle = languageIn(course.title);
    if (fromTitle !== 'none') return fromTitle;
    const fromDescription = languageIn(course.description);
    return fromDescription === 'none' ? null : fromDescription;
}

export interface CourseMarkProps { title: string; description?: string | null; size?: number }

/** Decorative course mark (the title names the course): language logo, or the generic programming glyph, in one container shape. */
export function CourseMark({ title, description, size = 48 }: CourseMarkProps) {
    const language = courseLanguage({ title, description });
    const logo = language ? COURSE_LOGOS[language] : null;
    // One neutral container for every course: canvas ground, inset hairline, rounded.md at the 48 px
    // tile size (scaled with the mark so smaller marks keep the same squircle).
    const container = { position: 'relative', width: size, height: size, flexShrink: 0, overflow: 'hidden',
        borderRadius: `${Math.round((radius.md * size) / 48)}px`, bgcolor: roles.bg.courseMark, boxShadow: `inset 0 0 0 1px ${roles.line.hairline}` } as const;
    if (!logo) {
        // No letters: one Deep Logo Blue programming glyph, the same for every such course.
        return <Box aria-hidden data-course-mark="generic" sx={{ ...container, display: 'grid', placeItems: 'center', color: roles.brand.courseMark }}>
            <SvgIcon viewBox="0 0 24 24" sx={{ fontSize: Math.round(size * 0.56), display: 'block', fill: 'none', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round' }}>
                <path d="m7.5 4.5-6 7.5 6 7.5m9-15 6 7.5-6 7.5" />
                <path d="m12 8 4 4-4 4-4-4Z" fill="currentColor" stroke="none" />
            </SvgIcon>
        </Box>;
    }
    // Size the file so the visible artwork's longer side is `scale × size`, then centre that artwork
    // (not the file box) in the container. Proportions are never changed.
    const fileHeight = logo.art.h * (1 / logo.aspect) >= logo.art.w
        ? (logo.scale * size) / logo.art.h
        : (logo.scale * size) / (logo.art.w * logo.aspect);
    const fileWidth = fileHeight * logo.aspect;
    const left = size / 2 - (logo.art.x + logo.art.w / 2) * fileWidth;
    const top = size / 2 - (logo.art.y + logo.art.h / 2) * fileHeight;
    return <Box aria-hidden data-course-mark={language} sx={container}>
        <Box component="img" src={logo.src} alt="" draggable={false} width={fileWidth} height={fileHeight} decoding="async"
            sx={{ position: 'absolute', left, top, width: fileWidth, height: fileHeight, objectFit: 'contain', display: 'block' }} />
    </Box>;
}
