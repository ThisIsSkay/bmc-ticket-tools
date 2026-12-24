// F14 (review of 2026-12-24): a signature pasted from Outlook keeps its line spacing and its cell colours.
// Outlook puts both where an email cannot carry them: in a style sheet and in a "background" shorthand.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as signature from '../lib/signature-html.mjs';

const ARIAL='font-family:Arial,Helvetica,sans-serif';
/** What the email contains after pasting this HTML. */
const pasted=html=>signature.signatureEmailHtml(signature.sanitizeSignatureHtml(signature.prepareSignatureHtml(html)));
// The shape of what Classic Outlook puts on the clipboard.
const word=(rules,body)=>`<html xmlns:o="urn:schemas-microsoft-com:office:office"><head><style><!--\n /* Font Definitions */\n @font-face {font-family:Calibri;}\n /* Style Definitions */\n ${rules}\n@page WordSection1 {size:612.0pt 792.0pt; margin:72.0pt 72.0pt 72.0pt 72.0pt;}\n--></style></head><body lang=EN-SG><!--StartFragment-->${body}<!--EndFragment--></body></html>`;
const NORMAL='p.MsoNormal, li.MsoNormal, div.MsoNormal\n\t{margin:0cm; margin-bottom:.0001pt; font-size:11.0pt; font-family:"Calibri",sans-serif;}';

test('F14: lines that Outlook shows without a gap have none in the email',()=>{
 assert.equal(pasted(word(NORMAL,`<p class=MsoNormal><b><span style='color:#1F3864'>Alex Example<o:p></o:p></span></b></p><p class="MsoNormal">IT Executive</p>`)),
  `<p style="margin:0;${ARIAL}"><b><span style="color:#1F3864">Alex Example</span></b></p><p style="margin:0;${ARIAL}">IT Executive</p>`);
 assert.equal(pasted('<p class=MsoNormal>Alex Example</p>'),`<p style="margin:0;${ARIAL}">Alex Example</p>`,'also without the style sheet');
 assert.equal(pasted(word('p.Address {margin-top:0in; margin-bottom:0in;}','<p class="Other Address">Level 1</p>')),`<p style="margin:0;${ARIAL}">Level 1</p>`,'any style with margin 0');
});
test('F14: spacing that the author chose is kept',()=>{
 assert.equal(pasted(word('p.MsoNormal {margin-top:0cm; margin-right:0cm; margin-bottom:8.0pt; margin-left:0cm;}','<p class=MsoNormal>Regards</p>')),`<p style="margin:0 0 8.0pt 0;${ARIAL}">Regards</p>`,'a style with space after');
 assert.equal(pasted(word(NORMAL,`<p class=MsoNormal style='margin-bottom:12.0pt'>Regards</p>`)),`<p style="margin:0 0 12.0pt 0;${ARIAL}">Regards</p>`,'space after set on the paragraph itself');
 assert.equal(pasted(word(NORMAL,`<p class=MsoNormal style='margin:6pt 0'>Regards</p>`)),`<p style="margin:6pt 0 6pt 0;${ARIAL}">Regards</p>`);
 for(const html of ['<p>Regards</p>',word('p {mso-margin-top-alt:auto; margin-right:0cm; margin-left:0cm;}','<p>Regards</p>')])assert.equal(pasted(html),`<p style="${ARIAL}">Regards</p>`,'an ordinary paragraph has the usual spacing');
 assert.equal(pasted('<p style="margin:0px;color:red">Regards</p>'),`<p style="color:red;margin:0;${ARIAL}">Regards</p>`);
});
test('F14: a filled cell keeps its colour, in the two forms that Outlook needs',()=>{
 const cell=attributes=>pasted(`<table><tr><td ${attributes}><span style='color:white'>Example Pte Ltd</span></td></tr></table>`).match(/<td[^>]*>/)[0];
 const navy=`<td bgcolor="#1F3864" style="background-color:#1F3864;${ARIAL}">`;
 for(const attributes of [`style='background:#1F3864'`,`style='background:rgb(31, 56, 100) none repeat scroll 0% 0%'`,`style='background-color:rgb(31 56 100)'`,`bgcolor="#1F3864"`,`bgcolor=#1F3864 style='background:#1F3864'`,`style='background:url(https://example.com/a.png) #1F3864'`])assert.equal(cell(attributes),navy,attributes);
 assert.equal(cell(`style='padding:4.0pt 6.0pt;background:navy'`),`<td bgcolor="#000080" style="padding:4.0pt 6.0pt;background-color:#000080;${ARIAL}">`,'a colour name');
 assert.equal(cell(`style='background:#13a'`),`<td bgcolor="#1133aa" style="background-color:#1133aa;${ARIAL}">`,'a short colour');
 for(const attributes of [`style='background:none'`,`style='background:transparent'`,`style='background-color:rgba(0, 0, 0, 0)'`,`style='background:url(https://example.com/a.png)'`])assert.equal(cell(attributes),`<td style="${ARIAL}">`,attributes);
 assert.match(pasted('<table bgcolor="#1F3864"><tr style="background:#DDEEFF"><td>x</td></tr></table>'),/^<table bgcolor="#1F3864" style="background-color:#1F3864"><tr bgcolor="#DDEEFF" style="background-color:#DDEEFF">/,'tables and rows as well');
 assert.equal(pasted('<span style="background:yellow">x</span>'),'<span style="background-color:#FFFF00">x</span>','text has no bgcolor');
});
test('F14: colours written as rgb() become hexadecimal',()=>{
 assert.equal(pasted('<div style="color:rgb(0, 0, 0);border:1px solid rgb(31,56,100)">x</div>'),`<div style="color:#000000;border:1px solid #1F3864;${ARIAL}">x</div>`);
 assert.equal(pasted('<span style="color:rgba(31, 56, 100, 1)">x</span>'),'<span style="color:#1F3864">x</span>');
});
test('F14: preparing a signature lets nothing through that was refused before',()=>{
 for(const [html,clean] of [
  [`<td bgcolor='#1F3864" onclick="alert(1)'>x</td>`,`<td style="${ARIAL}">x</td>`],
  [`<p class="MsoNormal" onclick="alert(1)" title=">">x</p>`,`<p style="margin:0;${ARIAL}">x</p>`],
  [`<p class=MsoNormal style="margin:0;position:fixed;behavior:url(#x)">x</p>`,`<p style="margin:0;${ARIAL}">x</p>`],
  ['<style>p{margin:0}</style><script>alert(1)</script><p>x</p>',`<p style="margin:0;${ARIAL}">x</p>`],
  ['<a href="https://example.com/?a=1&amp;style=2">ok</a>','<a href="https://example.com/?a=1&amp;style=2" target="_blank" rel="noopener noreferrer">ok</a>'],
 ])assert.equal(pasted(html),clean,html);
 for(const value of [undefined,null,'','plain text',5])assert.equal(signature.prepareSignatureHtml(value),String(value??''));
});
test('F14: a signature that is already saved keeps its look',()=>{
 const saved='<p>Best regards,</p><table><tr><td style="background-color:rgb(0,0,0);color:white">Alex Example</td></tr></table>';
 assert.equal(signature.signatureEmailHtml(saved),`<p style="${ARIAL}">Best regards,</p><table><tr><td style="background-color:rgb(0,0,0);color:white;${ARIAL}">Alex Example</td></tr></table>`);
});
