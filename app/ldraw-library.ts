/**
 * Finds LDraw library files by their reference, one file at a time.
 *
 * LDrawLoader assumes a single library with the official layout (parts/, parts/s/, p/, p/48/)
 * and only logs a warning when a subfile is missing, so a part can "load" without its tyre or
 * ball. No single mirror is enough here: the newer one keeps primitives flat inside parts/ and
 * jsDelivr answers 403 for some of its files, while the older one lacks recent parts. Looking
 * every file up across the packaged library and both mirrors avoids half-built parts.
 */

export const LDRAW = "https://cdn.jsdelivr.net/gh/remig/ldraw_parts@master/";
export const LEGACY_LDRAW = "https://cdn.jsdelivr.net/gh/pybricks/ldraw@master/";

/** Library key of a reference: lower case, forward slashes, without the parts/ or p/ folder. */
export const ldrawKey = (reference: string) =>
  reference
    .trim()
    .replace(/\\/g, "/")
    .toLowerCase()
    .replace(/^(?:parts|p)\/(?=.)/, "");

/** Mirror addresses to try, best first. */
export const ldrawCandidates = (key: string): string[] => {
  const official = key.startsWith("s/")
    ? [`parts/${key}`]
    : /^(?:8|48)\//.test(key)
      ? [`p/${key}`]
      : [`parts/${key}`, `p/${key}`];
  return [`${LDRAW}parts/${key}`, ...official.map((path) => LEGACY_LDRAW + path)];
};

type TextFetcher = (url: string) => Promise<string | undefined>;

const fetchText: TextFetcher = async (url) => {
  const response = await fetch(url);
  return response.ok ? response.text() : undefined;
};

export type LDrawLibrary = {
  /** Text of a library file. Rejects when no source has it. */
  read: (reference: string) => Promise<string>;
  /** Where a file that was read came from. */
  sourceOf: (reference: string) => string | undefined;
  /** Every file that could not be found so far. */
  missing: Set<string>;
};

/**
 * @param packagedBase URL of the packaged library (public/ldraw/), with its file-map.json.
 */
export const createLDrawLibrary = (
  packagedBase: string,
  get: TextFetcher = fetchText,
): LDrawLibrary => {
  const files = new Map<string, Promise<string>>(),
    sources = new Map<string, string>(),
    missing = new Set<string>();
  let packaged: Promise<Record<string, string>> | undefined;
  const packagedFiles = () =>
    (packaged ??= get(`${packagedBase}file-map.json`)
      .then((text) => JSON.parse(text ?? "{}") as Record<string, string>)
      .catch((): Record<string, string> => ({})));
  const find = async (key: string) => {
    const path = (await packagedFiles())[key],
      urls = [...(path ? [packagedBase + path] : []), ...ldrawCandidates(key)];
    for (const url of urls) {
      const text = await get(url).catch(() => undefined);
      if (text === undefined) continue;
      sources.set(key, url);
      missing.delete(key);
      return text;
    }
    missing.add(key);
    files.delete(key); // A network failure may be temporary: look again next time.
    throw new Error(`LDraw file ${key} was not found in any library`);
  };
  return {
    read: (reference) => {
      const key = ldrawKey(reference),
        file = files.get(key) ?? find(key);
      files.set(key, file);
      return file;
    },
    sourceOf: (reference) => sources.get(ldrawKey(reference)),
    missing,
  };
};
