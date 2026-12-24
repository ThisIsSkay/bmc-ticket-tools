// Deliberate errors for scripts/prove-checks.mjs. Each breaks one rule that users rely on; the check beside it must
// notice. When a rule gets a new test, add an error here that the test alone notices.
const SURVEY = 'prototype/customer-survey/', APP = `${SURVEY}app.mjs`, MATCH = `${SURVEY}lib/match.mjs`, DRAFT = `${SURVEY}lib/draft.mjs`, SCOPE = `${SURVEY}lib/scope.mjs`, FILE = `${SURVEY}lib/import.mjs`, SETTINGS = `${SURVEY}lib/settings.mjs`;
const SHELL = 'src/unified/UnifiedApp.tsx';
const list = [];
/** check: 'unit:<file in src/test>', 'scripts:<file in scripts/test>', 'email', 'survey', 'references:<group>' or 'browser:<name>'. */
const breaks = (id, check, rule, file, find, replace = '') => list.push({ id, check, rule, file, find, replace });

// ---- Customer Survey: the right people ----
breaks('S01', 'survey', 'status is exactly Resolved', SCOPE, "trim().toLowerCase() === 'resolved'", "trim().toLowerCase().startsWith('resolved')");
breaks('S02', 'survey', 'only the three EUC groups are offered', SCOPE, '/^(?:NCC_|NCCS_)?EUC$/i.test(name.trim())', '/EUC/i.test(name.trim())');
breaks('S03', 'survey', 'the latest Resolved day is proposed', SCOPE, '.filter(Boolean))].sort().reverse();', '.filter(Boolean))].sort();');
breaks('S04', 'scripts:readers-agree', 'an afternoon ticket stays on its day', SCOPE, 'Math.floor(value + 1e-9)', 'Math.round(value)');
breaks('S05', 'survey', 'a reordered name of three or more words needs a check', MATCH, 'writtenWords(k).length===2', 'writtenWords(k).length<4');
breaks('S06', 'survey', 'the other word ends mean another person', MATCH, 'k=>k.compact===a.compact&&onlyJoined(a,k)', 'k=>k.compact===a.compact');
breaks('S07', 'survey', 'characters nobody sees do not hide a second person of the same name', MATCH, ".replace(/\\p{Cf}/gu,'').trim()", '.trim()');
breaks('S08', 'survey', 'a name without its middle part needs a check', MATCH, 'aliases:full&&exact(full)!==exact(name)?[full]:[]', 'aliases:[joinName(first,last)]');
breaks('S09', 'browser:survey-recipients', 'a changed day clears the matches and recipients', APP, "scope.day=$('scopeDay').value;invalidate();refreshScope(false);", "scope.day=$('scopeDay').value;refreshScope(false);");
breaks('S10', 'browser:survey-recipients', 'a changed date order clears the matches and recipients', APP, 'remember();invalidate();refreshScope(true);', 'remember();refreshScope(true);');
breaks('S11', 'browser:survey-recipients', 'choosing another person takes the confirmation back', APP, 'chosen.set(id,Number(event.target.value));decisions.delete(id);render();', 'chosen.set(id,Number(event.target.value));render();');
breaks('S12', 'browser:survey-recipients', 'Confirm all asks first', APP, 'if(!confirm(`Confirm ${rows.length} unique', 'if(false&&!confirm(`Confirm ${rows.length} unique');
breaks('S13', 'browser:survey-recipients', 'Confirm all skips repeated ticket IDs', APP, "r.status==='Unique proposal'&&!r.duplicateTicket&&", "r.status==='Unique proposal'&&");
breaks('S14', 'browser:survey-recipients', 'Confirm all does not bring back an excluded ticket', APP, '&&!decisions.has(r.id)&&chosen.get(r.id)', "&&decisions.get(r.id)?.status!=='Confirmed'&&chosen.get(r.id)");
breaks('S15', 'browser:delivery', 'a double-click confirms one ticket', APP, 'if(!action||event.detail>1)return;', 'if(!action)return;');
breaks('S16', 'browser:survey-recipients', 'every ticket is on one of the pages', APP, 'visible.slice(page*30,page*30+30)', 'visible.slice(page*30,page*30+29)');
breaks('S17', 'browser:survey-recipients', 'Next shows the following tickets', APP, "$('next').onclick=()=>{page++;render();};");
// ---- Customer Survey: the draft ----
breaks('S20', 'survey', 'customers are in Bcc only (.eml)', DRAFT, "...addressHeader('Bcc', recipients),", "...addressHeader('Cc', recipients),");
breaks('S21', 'survey', 'customers are in Bcc only (Gmail)', DRAFT, "'&bcc=' + enc(recipients.join(','))", "'&cc=' + enc(recipients.join(','))");
breaks('S22', 'survey', 'To never holds an address of the contact list', DRAFT, 'const inBcc = new Set([...recipients, ...customers]', 'const inBcc = new Set([...recipients]');
breaks('S23', 'survey', '500 recipients are allowed', DRAFT, 'if (recipients.length > MAX_RECIPIENTS)', 'if (recipients.length >= MAX_RECIPIENTS)');
breaks('S24', 'survey', 'every person once', DRAFT, 'seen.has(value.toLowerCase())', 'seen.has(value)');
breaks('S25', 'survey', 'a field in braces that is never filled in stops the draft', DRAFT, 'if (fields?.length) return', 'if (false) return');
breaks('S26', 'survey', 'Outlook gets semicolons', DRAFT, "app === 'gmail' ? ', ' : '; '", "', '");
breaks('S27', 'survey', 'Arial on every text of the email', DRAFT, '<p style="margin:0 0 14px 0;${F}font-size:14px;', '<p style="margin:0 0 14px 0;font-size:14px;');
breaks('S28', 'browser:survey-recipients', 'the question before the draft names the day', APP, "...row('Resolved on',scope.day),");
breaks('S29', 'browser:survey-recipients', 'a list too long for a link is copied', APP, 'const copying=g.bccInUrl?null:copyText(bccText(g.recipients,kind));', 'const copying=g.bccInUrl?null:Promise.resolve();');
breaks('S30', 'browser:unified', 'an open question closes when a new file is on its way', APP, ' cancelPendingSend(); // CX-14: a new file is on its way', ' // CX-14: a new file is on its way');
breaks('S31', 'browser:survey', 'the number of undecided tickets is said', APP, 'const n=results.filter(r=>!decisions.has(r.id)).length;', "const n=results.filter(r=>!decisions.has(r.id)&&r.status==='Ambiguous').length;");
// ---- Customer Survey: files and settings ----
breaks('S40', 'scripts:readers-agree', 'every row counts, whatever size the sheet claims', FILE, 'cellDates:false,nodim:true}', 'cellDates:false}');
breaks('S41', 'scripts:readers-agree', 'the same sheet as the other tools', FILE, 'sort((a,b)=>b.known-a.known||b.count-a.count)', 'sort((a,b)=>b.count-a.count)');
breaks('S42', 'survey', 'only the listed settings are saved', SETTINGS, '  return {\n    draft: {', '  return {\n    ...value,\n    draft: {');
breaks('S43', 'survey', 'two windows keep the group ticks of each other', SETTINGS, '...(stored.groups ?? []), ');
breaks('S44', 'browser:survey', 'no address of the contact list is saved', APP, "$('review').hidden=false;// Owner, 2026-12-14", "$('review').hidden=false;localStorage.setItem('last-matches',JSON.stringify(results.map(r=>r.candidates[0]?.entry.email)));// Owner, 2026-12-14");

// ---- The bar and the frame around the tools ----
breaks('U01', 'browser:unified', 'a ✓ compares the content, not only the name', SHELL, 'value.sig !== shared.sig', 'value.sig.length !== shared.sig.length');
breaks('U02', 'browser:shell', 'the Survey reports the content of its file', APP, "sig:name?fileSig.ticket:'',");
breaks('U03', 'browser:file-reading', 'a tab with fewer rows gets a !', SHELL, 'if (rows !== undefined && rows < most) states[id]', 'if (rows !== undefined && rows > most) states[id]');
breaks('U04', 'browser:shell', 'a section that does not arrive says so after 20 seconds', SHELL, 'const LOAD_LIMIT_MS = 20_000', 'const LOAD_LIMIT_MS = 24_000');
breaks('U05', 'browser:shell', 'a new file starts without a ✓', SHELL, '    setStatus({})\n');
breaks('U06', 'browser:interface', 'one upload feeds sections that were not open yet', SHELL, '    setVisited(TOOLS.map((item) => item.id))\n');
breaks('U07', 'browser:shell', 'Try again loads the section', SHELL, '    setAttempts((state) => ({ ...state, [id]: (state[id] ?? 0) + 1 }))\n');
breaks('U08', 'browser:unified', 'changing tabs keeps all work', SHELL, '{TOOLS.filter((item) => item.frameSrc && visited.includes(item.id)).map((item) => (', '{TOOLS.filter((item) => item.frameSrc && item.id === tool).map((item) => (');
breaks('U09', 'browser:unified', 'leaving the page asks while WhatsApp has a file', SHELL, 'const hasLoadedData = () => whatsappHasData.current || ', 'const hasLoadedData = () => ');
breaks('U10', 'browser:shell', 'the theme is saved only when a person chooses it', SHELL, "    document.documentElement.style.colorScheme = theme\n", "    document.documentElement.style.colorScheme = theme\n    saveTheme(theme)\n");

export const DELIBERATE_ERRORS = list;
