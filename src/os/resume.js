import { education, experience, person, projects, resumeProjects, skills } from '../content.js';

const list = (points) => `<ul>${points.map((p) => `<li>${p}</li>`).join('')}</ul>`;
const short = (url) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

export function resumeHtml() {
  return `
    <h2>${person.name}</h2>
    <p class="contact">${person.location} · <a href="mailto:${person.email}">${person.email}</a> · <a href="${person.github}">${short(person.github)}</a> · <a href="${person.linkedin}">${short(person.linkedin)}</a></p>
    <h3>Education</h3>
    ${education.map((e) => `<div class="row"><h4>${e.name}</h4><span>${e.when}</span></div><div>${e.link ? `<a href="${e.link}">${e.org}</a>` : e.org}</div>`).join('')}
    <h3>Projects</h3>
    ${resumeProjects.map((r) => {
      const { repo } = projects.find((p) => p.id === r.id);
      return `<div class="row"><h4>${r.title}</h4><a href="${repo}">GitHub</a></div>${list(r.points)}`;
    }).join('')}
    <h3>Experience</h3>
    ${experience.map((e) => `<div class="row"><h4>${e.org}, ${e.role.toLowerCase()}</h4><span>${e.when}</span></div>${list(e.points)}`).join('')}
    <h3>Skills</h3>
    ${skills.map(([k, v]) => `<div><strong>${k}:</strong> ${v}</div>`).join('')}`;
}
