
// server/core/topicAnalyzer.js
export function extractMainTopic(text) {
  if (!text || typeof text !== 'string') return 'geral';
  
  // Remove pontuação e converte para minúsculas
  const cleanText = text.toLowerCase()
    .replace(/[^\w\sáéíóúãõâêîôûàèìòùç]/g, ' ')
    .trim();
  
  if (!cleanText) return 'geral';
  
  // Divide em palavras
  const words = cleanText.split(/\s+/)
    .filter(w => w.length > 3);
  
  // Palavras comuns em português
  const commonWords = [
    'como', 'qual', 'quem', 'onde', 'porque', 'sobre', 'quando',
    'para', 'isso', 'aquele', 'muito', 'pouco', 'todo', 'tudo',
    'sobre', 'sobre', 'sobre', 'estou', 'está', 'estão', 'estamos',
    'você', 'vocês', 'nosso', 'nossa', 'seus', 'suas', 'minha', 'meu',
    'tem', 'têm', 'tinha', 'ter', 'ser', 'estar', 'ficar', 'fazer',
    'pode', 'deve', 'precisa', 'quer', 'gosta', 'odeia', 'amo', 'adoro'
  ];
  
  // Encontra primeira palavra não-comum
  for (const word of words) {
    if (!commonWords.includes(word)) {
      return word;
    }
  }
  
  // Se todas forem comuns, retorna a mais longa
  if (words.length > 0) {
    return words.reduce((longest, current) => 
      current.length > longest.length ? current : longest
    );
  }
  
  return 'geral';
}

export function extractAllTopics(text, limit = 3) {
  if (!text || typeof text !== 'string') return [];
  
  const cleanText = text.toLowerCase()
    .replace(/[^\w\sáéíóúãõâêîôûàèìòùç]/g, ' ')
    .trim();
  
  const words = cleanText.split(/\s+/)
    .filter(w => w.length > 3);
  
  const commonWords = [
    'como', 'qual', 'quem', 'onde', 'porque', 'sobre', 'quando',
    'para', 'isso', 'aquele', 'muito', 'pouco', 'todo', 'tudo'
  ];
  
  const uniqueTopics = [...new Set(
    words.filter(w => !commonWords.includes(w))
  )];
  
  return uniqueTopics.slice(0, limit);
}

// Nova função: detecta tipo de tópico (acentos não importam)
export function detectTopicType(text) {
  const lower = String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (["tecnologia", "computador", "programacao", "codigo", "programar", "app", "celular", "software", "inteligencia artificial", "robotica"].some((k) => lower.includes(k))) {
    return "tecnologia";
  }

  if (["musica", "cantar", "cantor", "banda", "som", "playlist", "violao", "guitarra", "show"].some((k) => lower.includes(k))) {
    return "música";
  }

  if (["filme", "serie", "cinema", "netflix", "anime", "jogo", "game", "youtube", "streaming"].some((k) => lower.includes(k))) {
    return "entretenimento";
  }

  if (["comida", "restaurante", "fome", "comer", "receita", "cafe", "pizza", "doce", "cozinha"].some((k) => lower.includes(k))) {
    return "comida";
  }

  if (["emocao", "emocoes", "sentimento", "triste", "feliz", "ansiedade", "medo", "amor", "saudade", "raiva"].some((k) => lower.includes(k))) {
    return "emoções";
  }

  return "geral";
}
