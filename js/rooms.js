/* Azure Escape — game bootstrap.
   Room content lives in rooms-1.js and rooms-2.js (loaded after this file).
   Each room: briefing, evidence, three locks (Investigate / Change / Test), debrief.
   Lock kinds: 'choice' (single question) and 'steps' (chain of decisions).
   Each option: { text, ok, why, output? }. Wrong answers add damage. */

const GAME = {
  title: "Azure Escape",
  tagline: "Night shift at Contoso Cloud",
  rooms: []
};
