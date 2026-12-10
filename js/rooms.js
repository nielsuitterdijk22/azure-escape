/* Cloud Escape — game bootstrap.
   Azure room content lives in rooms-1.js and rooms-2.js; AWS room content in
   aws-rooms-1.js and aws-rooms-2.js (all loaded after this file).
   Each room: briefing, evidence, three locks (Investigate / Change / Test), debrief.
   Lock kinds: 'choice' (single question) and 'steps' (chain of decisions).
   Each option: { text, ok, why, output? }. Wrong answers add damage. */

const GAME = {
  title: "Cloud Escape",
  tagline: "Night shift at Contoso Cloud",
  rooms: [],      // Azure rooms (js/rooms-1.js, js/rooms-2.js)
  awsRooms: []    // AWS rooms   (js/aws-rooms-1.js, js/aws-rooms-2.js)
};
