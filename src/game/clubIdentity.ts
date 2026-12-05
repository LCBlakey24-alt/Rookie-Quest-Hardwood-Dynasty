const places = [
  ['Derby', 'DER'], ['Exeter', 'EXE'], ['Lancaster', 'LAN'], ['Oxford', 'OXF'],
  ['Plymouth', 'PLY'], ['Preston', 'PRE'], ['Swansea', 'SWA'], ['York', 'YRK'],
] as const;
const nicknames = ['Comets', 'Owls', 'Forge', 'Rooks', 'Storm', 'Foxfire', 'Orbit', 'Falcons'] as const;
const palettes = [
  ['#2563EB', '#11234B', '#BFDBFE'], ['#C2410C', '#371914', '#FED7AA'],
  ['#15803D', '#102E25', '#BBF7D0'], ['#6D28D9', '#2D1550', '#E9D5FF'],
] as const;

export function suggestClub(seed: number) {
  const index = seed >>> 0;
  const [city, shortName] = places[index % places.length];
  const nickname = nicknames[Math.floor(index / places.length) % nicknames.length];
  const [primaryColor, secondaryColor, tertiaryColor] = palettes[Math.floor(index / (places.length * nicknames.length)) % palettes.length];
  return { name: `${city} ${nickname}`, city, shortName, primaryColor, secondaryColor, tertiaryColor };
}

export function createPlaceholderCrest(code: string, primaryColor: string, secondaryColor: string) {
  const initials = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'CLB';
  const safeColour = (colour: string, fallback: string) => /^#[\da-fA-F]{6}$/.test(colour) ? colour : fallback;
  const primary = safeColour(primaryColor, '#2563EB');
  const secondary = safeColour(secondaryColor, '#11234B');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><path d="M10 10H86V56Q76 75 48 88Q20 75 10 56Z" fill="${secondary}" stroke="${primary}" stroke-width="5"/><text x="48" y="57" text-anchor="middle" fill="#fff" font-family="sans-serif" font-size="25" font-weight="bold">${initials}</text></svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}
