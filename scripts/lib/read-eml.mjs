// Reads an email file as strictly as a mail program may, and stops where one could go wrong: line ends and lengths, headers,
// parts, base64. (Whether an address or a character set makes sense is not its business.) The headers end at the FIRST empty line:
// on 2026-11-10 an empty Cc or Bcc left one in the middle of them, so the rest was shown as raw code. That was taken for a
// limit of Classic Outlook, and Email Reports hid the .eml for it until 2026-12-28.

/** {headers, type, parts} or, for a single part, {headers, type, name, bytes}. Header names are in small letters. */
export function readEml(text) {
  const stop = (why, where = '') => { throw new Error(`Not a correct email file: ${why}: ${JSON.stringify(where.slice(0, 90))}`); };
  const strange = /[^\t\r\n\x20-\x7e]|\r(?!\n)|(?<!\r)\n/.exec(text);
  if (strange) stop('a character or a line end that is not allowed', text.slice(Math.max(0, strange.index - 40)));
  const long = text.split('\r\n').find((line) => line.length > 998);
  if (long) stop('a line is too long', long);
  const read = (part) => {
    const end = part.indexOf('\r\n\r\n'), headers = {};
    if (end < 0) stop('the headers do not end', part);
    for (const line of part.slice(0, end).replace(/\r\n[ \t]+/g, ' ').split('\r\n')) {
      const [, name, value] = /^([A-Za-z-]+): ?(.*)$/.exec(line) ?? stop('this is not a header', line);
      if (name.toLowerCase() in headers) stop('a header stands twice', line);
      headers[name.toLowerCase()] = value;
    }
    const full = headers['content-type'] ?? stop('no Content-Type', part), type = full.split(';')[0], body = part.slice(end + 4);
    if (type.startsWith('multipart/')) {
      const boundary = /; boundary="([^"]+)"$/.exec(full)?.[1] ?? stop('no boundary', full);
      const [before, ...pieces] = `\r\n${body}`.split(`\r\n--${boundary}`), after = pieces.pop();
      if (before) stop('text before the first part', before);
      if (!/^--(?:\r\n)?$/.test(after ?? '')) stop('the last part is not closed', after ?? body);
      if (!pieces.length) stop('no part', body);
      return { headers, type, parts: pieces.map((piece) => (piece.startsWith('\r\n') ? read(piece.slice(2)) : stop('a part does not start on its own line', piece))) };
    }
    if (headers['content-transfer-encoding'] !== 'base64') stop('a part is not base64', part);
    const lines = body.replace(/\r\n$/, '').split('\r\n'), data = lines.join(''), bytes = Buffer.from(data, 'base64');
    if (lines.some((line) => line.length > 76) || bytes.toString('base64') !== data) stop('damaged base64', body);
    const names = [full, headers['content-disposition'] ?? ''].map((header) => /; (?:file)?name="([^"]+)"$/.exec(header)?.[1]).filter(Boolean);
    if (new Set(names).size > 1) stop('two names for one file', names.join(' and '));
    return { headers, type, name: names[0] ?? '', bytes };
  };
  return read(text);
}

/** The parts of a report email: {headers, html, images: {cid: part}, files}. html has its pictures back in place, as in the preview. */
export function reportEmail(text) {
  const mail = readEml(text), [message, ...files] = mail.type === 'multipart/mixed' ? mail.parts : [mail];
  const [page, ...pictures] = message.type === 'multipart/related' ? message.parts : [message];
  const images = Object.fromEntries(pictures.map((part) => [part.headers['content-id'].replace(/^<|>$/g, ''), part]));
  const html = page.bytes.toString('utf8').replace(/src="cid:([^"]+)"/g, (_, cid) => `src="data:${images[cid].type};base64,${images[cid].bytes.toString('base64')}"`);
  return { headers: mail.headers, type: mail.type, html, images, files };
}
