/**
 * Distância euclidiana entre dois vetores Float32 (ou arrays).
 * Igual ao faceapi.euclideanDistance do lado do cliente.
 */
function euclideanDistance(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

/**
 * Compara um descritor novo contra uma lista de participantes.
 * Retorna o participante mais próximo e a distância, ou null se nenhum
 * estiver abaixo do threshold.
 */
function findBestMatch(newDescriptor, participants, threshold) {
  let best = null;
  let bestDistance = Infinity;

  for (const p of participants) {
    if (!p.descriptor || !Array.isArray(p.descriptor)) continue;
    const dist = euclideanDistance(newDescriptor, p.descriptor);
    if (dist < threshold && dist < bestDistance) {
      bestDistance = dist;
      best = { participant: p, distance: dist };
    }
  }

  return best;
}

module.exports = { euclideanDistance, findBestMatch };
