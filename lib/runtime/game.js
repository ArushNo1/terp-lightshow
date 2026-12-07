export async function loadGame() {
  const response = await fetch('../../data/game.json');
  if (!response.ok) throw new Error('Game request failed');
  return response.json();
}
