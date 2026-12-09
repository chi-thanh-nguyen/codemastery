import { Box, SvgIcon } from '@mui/material';
import { radius, roles } from '../../app/theme/theme';
import pythonLogo from './course-logo-python.svg';
import typescriptLogo from './course-logo-typescript.svg';
import cLogo from './course-logo-c.svg';
import cppLogo from './course-logo-cpp.svg';

/**
 * Course marks (DESIGN r25): approved official or explicitly attributed community artwork for the language a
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
 * - C#: no applicable graphical-mark permission established under Microsoft
 *   https://www.microsoft.com/en-us/legal/intellectualproperty/trademarks; keep fallback.
 * - TypeScript: ts-logo-256.svg from the asset pack at https://www.typescriptlang.org/branding/
 *   (byte-identical). TypeScript is a trademark of Microsoft Corporation.
 *
 * The course API has no language field, so the language is read from what the course says about
 * itself: its title, else its description, and only when exactly one language is named. A course
 * that names no language, several languages, or one without an approved logo here gets the generic
 * course mark instead (one Deep Logo Blue programming glyph in the same neutral container); no logo is ever guessed.
 */
export type CourseLanguage = 'python' | 'typescript' | 'c' | 'cpp';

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
};

// Recognized language names in a course title or description. Only names with an entry in
// COURSE_LOGOS resolve to a logo; the others still count, so "Python and Java" is ambiguous, not Python.
const PROGRAMMING_TOPIC = '(?:pointers?|memory(?:\\s+management)?|arrays?|strings?|functions?|structs?|unions?|enums?|types?|variables?|recursion|loops?|algorithms?|data\\s+structures|preprocessor|macros?|files?|input|output|concurrency|atomics?|threads?|systems?|embedded)';
const LANGUAGE_NAMES: { pattern: RegExp; id: CourseLanguage | null }[] = [
    { pattern: /\bpython\b/i, id: 'python' },
    { pattern: /\btypescript\b/i, id: 'typescript' },
    { pattern: /\bjavascript\b/i, id: null }, { pattern: /\bjava\b/i, id: null }, { pattern: /(?:^|[^\w+#-])c\+\+(?![\w+])/i, id: 'cpp' },
    { pattern: /(?:^|[^\w+#-])c#(?![\w#])|\bc\s*sharp\b/i, id: null },
    { pattern: /(?:^|[^\w+#-])c(?:89|90|95|99|11|17|18|23)?(?![\w+#-])/i, id: 'c' },
    { pattern: /\bobjective[ -]c(?:\+\+)?\b/i, id: null },
    { pattern: /\b(?:kotlin|swift|ruby|php|rust|golang|scala|haskell|dart|perl|lua|matlab|fortran|cobol)\b/i, id: null },
];

/** Go is also an English verb: require a language label, course context or an adjacent named-language list. */
function namesGo(text: string): boolean {
    if (!/\bgo\b/i.test(text)) return false;
    if (/^\s*go(?:\s*$|\s*[:—–]|\s+-\s+)/i.test(text)) return true;
    const courseTerm = `(?:programming|language|fundamentals|basics|essentials|tutorials?|development|course|${PROGRAMMING_TOPIC})`;
    const courseSuffix = new RegExp(`^\\s+${courseTerm}\\b|^\\s+for\\s+(?:[\\w+#]+\\s+)?(?:beginners|developers|programmers)\\b`, 'i');
    const coursePrefix = /\b(?:in|with)\s+$|\b(?:programming|coding|introduction|intro|learn|learning|modern|advanced)\s+(?:(?:in|with|to)\s+)?$/i;
    const connector = new RegExp(`^\\s*(?:(?:${courseTerm}|and|or)\\s+)*(?:[,/+&]|and|or|versus|vs\\.?|to)\\s*$`, 'i');
    const references = LANGUAGE_NAMES.flatMap(({ pattern }) => [...text.matchAll(new RegExp(pattern.source, 'gi'))].map(match => {
        // C-family patterns consume a preceding delimiter; it belongs to the list, not the name.
        const name = match[0].replace(/^[^\w]+/, '');
        return { start: match.index + match[0].length - name.length, end: match.index + match[0].length };
    }));
    return [...text.matchAll(/\bgo\b/gi)].some(match => {
        const start = match.index, end = start + match[0].length;
        if (text[start - 1] === '-' || text[end] === '-') return false;
        const before = text.slice(0, start), after = text.slice(end);
        if (coursePrefix.test(before) || courseSuffix.test(after)) return true;
        return references.some(reference => reference.start >= end
            ? connector.test(text.slice(end, reference.start))
            : reference.end <= start && connector.test(text.slice(reference.end, start))
                && (/^\s*(?:$|[:,;.!?)])/u.test(after) || courseSuffix.test(after)));
    });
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
    return new RegExp(`^\\s*c\\s+${PROGRAMMING_TOPIC}\\b`, 'i').test(text)
        || new RegExp(`\\b${PROGRAMMING_TOPIC}\\b[\\s\\S]*\\b(?:in|with)\\s+c(?![\\w+#-])`, 'i').test(text);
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
