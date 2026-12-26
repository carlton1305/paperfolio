# paperfolio

Carlton Subrata's portfolio: a 3D desk with an old computer on it. Turn the computer on to use the desktop inside, or click an object on the desk to open its project.

## Run it

```sh
npm install
npm run dev      # local site with live reload
npm run build    # production files in dist/
```

On Vercel, import the repository and keep the detected Vite settings.

## Change it

| To change | Edit |
| --- | --- |
| Any text, link, project or number | `src/content.js` |
| Charts in the project pages | `src/os/charts.js` |
| Desktop windows and their look | `src/os/os.js`, `src/os/os.css` |
| The computer | `src/scene/computer.js` |
| Objects on the desk | `src/scene/props.js` |
| Camera, lights and layout of the room | `src/scene/room.js` |

Every project has its own link, for example `/#uber` or `/#fraud`.

To refresh the PDF résumé, open `/resume.html`, print it to PDF, and save it as `public/carlton-subrata-resume.pdf`.

## How the screen works

The desktop is ordinary HTML placed in the 3D scene with three.js's `CSS3DRenderer`, behind the WebGL canvas. The monitor's screen is a transparent hole in that canvas, so the text stays sharp and links, selection and the keyboard work. On small windows the desktop fills the whole window, and without WebGL the site opens straight to it.
