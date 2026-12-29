// Original Uncle Watch sprite. Keep its five pixel paths intact. Clip the shared
// tail/feet layer into separate pieces so the tail can twitch while the feet stay put.
const sprite = `<svg data-mouse="idle" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 20 17" aria-hidden="true" shape-rendering="crispEdges">
  <defs>
    <path id="tail-and-paws" fill="#be7781" d="M16 14h2v-3h1V9h-2V8h3v6h-2v1h-3zm-9 1h2v2H6v-1h1zm5 0h2v1h1v1h-3z"/>
    <clipPath id="paws"><rect y="15" width="20" height="2"/></clipPath>
    <clipPath id="tail"><rect width="20" height="15"/></clipPath>
  </defs>
  <path class="mouse-shadow" d="M2 17h16v1H2z" fill="#071630" opacity=".55"/>
  <g class="mouse-body">
    <g class="mouse-tail"><use xlink:href="#tail-and-paws" clip-path="url(#tail)"/></g>
    <use xlink:href="#tail-and-paws" clip-path="url(#paws)"/>
    <path fill="#9597b7" d="M4 7H3V4h1V3h3v1h1v2h1V3h1V2h4v1h1v4h-1v1h2v2h1v4h-2v1H4v-1H2v-1H1v-2h1v-1h1V8h1z"/>
    <path fill="#ffc4c1" d="M11 4h2v3h-3V5h1zM0 11h2v2H0zM4 4h2v2H4z"/>
    <path class="mouse-eye" fill="#191f38" d="M5 9h2v2H5z"/>
    <path fill="#d7d8eb" d="M3 12h5v1h6v1H4v-1H3z"/>
  </g>
  <path class="mouse-spark" fill="#ffdc8a" d="M1 1h1v2h2v1H2v2H1V4h-2V3h2zM16-1h1v1h1v1h-1v1h-1V1h-1V0h1z"/>
</svg>`;

const style = `
[data-mouse]{display:block;aspect-ratio:20/17;overflow:visible;pointer-events:none}
.mouse-body{transform-origin:10px 17px;animation:mouseSniff 4.8s steps(3,end) infinite}
.mouse-tail{transform-origin:16px 14px;animation:mouseTail 3.6s steps(4,end) infinite}
.mouse-eye{transform-origin:6px 11px;animation:mouseBlink 4.7s steps(1,end) infinite}
.mouse-spark{opacity:0}
[data-mouse=jump] .mouse-body{animation:mouseHop .64s cubic-bezier(.35,0,.45,1)}
[data-mouse=jump] .mouse-spark{animation:mouseSpark .8s steps(5,end)}
[data-mouse=run] .mouse-body{animation:mouseRun .6s steps(6,end)}
[data-mouse=inspect] .mouse-body{animation:mouseRead .85s steps(6,end)}
[data-mouse=sleep] .mouse-eye{animation:none;transform:scaleY(.42)}
[data-mouse=sleep] .mouse-body{animation:mouseNap 2.8s steps(3,end) infinite}
[data-mouse=sleep] .mouse-tail{animation:none}
@keyframes mouseBlink{0%,91%,97%,100%{transform:none}92%,96%{transform:scaleY(.35)}94%{transform:none}}
@keyframes mouseTail{0%,64%,82%,100%{transform:none}70%{transform:rotate(17deg)}76%{transform:rotate(-10deg)}}
@keyframes mouseSniff{0%,42%,68%,100%{transform:none}49%,60%{transform:translateY(-.4px) rotate(3deg)}55%{transform:translateY(-.7px) rotate(1deg)}}
@keyframes mouseRun{0%,100%{transform:none}18%{transform:translate(-1px,-1px)}36%{transform:translate(-2px,0)}55%{transform:translate(-2px,-1px)}75%{transform:translate(-1px,0)}}
@keyframes mouseRead{0%,100%{transform:none}35%,72%{transform:translateX(-1.5px) rotate(-6deg)}}
@keyframes mouseHop{0%,100%{transform:none}11%,80%{transform:scale(1.03,.93)}42%{transform:translateY(-3.5px) rotate(4deg)}}
@keyframes mouseSpark{0%,15%,100%{opacity:0}20%,65%{opacity:1;transform:translateY(-2px)}}
@keyframes mouseNap{50%{transform:scaleY(.95)}}
@media(prefers-reduced-motion:reduce){[data-mouse] *, .desk-note, .desk-lens{animation:none!important;transition:none!important}}
`;

// Shared hand-drawn desk with a clue set by the active disclosure.
const desk = `<div class="desk" aria-hidden="true">
  <svg class="desk-note" viewBox="0 0 40 38" shape-rendering="crispEdges">
    <path fill="#101a34" d="M2 2h23l4 4v31H2z"/>
    <path fill="#c29462" d="M1 0h22l5 5v30H1z"/>
    <path fill="#fff2c9" d="M2 1h20v6h5v26H2z"/>
    <path fill="#67819b" d="M5 6h14v2H5zm0 5h18v2H5zm0 5h18v2H5zm0 6h7v2H5z"/>
    <path fill="#dd7669" d="M5 27h11v2H5z"/>
    <g class="desk-lens">
      <path stroke="#562f42" stroke-width="5" d="M31 27l7 8"/>
      <path stroke="#e09e61" stroke-width="3" d="M31 27l7 8"/>
      <circle cx="25" cy="20" r="11" stroke="#403757" stroke-width="1.5" fill="#ffcd7d"/>
      <circle cx="25" cy="20" r="8.5" fill="#c4f3f4"/>
      <text id="clue" x="25" y="23" text-anchor="middle" font-family="monospace" font-size="8" font-weight="bold" fill="#293756"></text>
    </g>
  </svg>
  ${sprite}
</div>`;
const deskStyle = `
.desk{position:relative;flex:none;width:clamp(158px,26vw,220px);aspect-ratio:2/1;pointer-events:none;z-index:1}
.desk [data-mouse]{position:absolute;width:46%;right:0;bottom:3%}
.desk-note{position:absolute;left:4%;bottom:3%;width:45%}
.desk:has([data-mouse=inspect]) .desk-lens{animation:deskRead .82s steps(8,end)}
@keyframes deskRead{35%,75%{transform:translate(-3px,2px)}}
@media(max-width:600px){.desk{width:clamp(100px,31vw,162px)}}
`;
export function withMouse(template) {
  const documents = template.includes('<!-- DESK -->');
  return template.replace('/* MOUSE */', style + (documents ? deskStyle : ''))
    .replace(documents ? '<!-- DESK -->' : '<!-- MOUSE -->', documents ? desk : sprite);
}
