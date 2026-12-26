import { resumeHtml } from './os/resume.js';
import { person } from './content.js';

document.querySelector('#resume').innerHTML = resumeHtml();
const pdf = document.querySelector('#pdf');
pdf.href = `./${person.resumePdf}`;
pdf.download = '';
