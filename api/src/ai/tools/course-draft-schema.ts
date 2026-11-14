// The JSON schema of a drafted course, shared by every AI entry point that produces one (the chat assistant's `create_course_draft` tool and the
// Studio's "Générer avec l'IA"): one description of the shape the model fills, one mapper (course-draft-mapper.ts) that turns it into a real course.
export const COURSE_DRAFT_PARAMETERS = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'Titre du cours' },
    description: { type: 'string', description: 'Description courte (1-2 phrases), affichée dans la bibliothèque' },
    category: { type: 'string', description: 'Ex. Phishing, Mots de passe, Authentification (MFA), Ingénierie sociale, Sécurité e-mail, Télétravail, Protection des données, Sécurité générale, Fondamentaux' },
    difficulty: { type: 'string', enum: ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'] },
    durationMinutes: { type: 'integer', description: 'Durée estimée en minutes' },
    objectives: { type: 'array', items: { type: 'string' }, description: '3 à 5 objectifs pédagogiques, phrases courtes commençant par un verbe' },
    sections: {
      type: 'array',
      description: 'Les parties du cours, dans l’ordre de lecture',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          items: {
            type: 'array',
            description: 'Le contenu de cette partie, dans l’ordre',
            items: {
              type: 'object',
              properties: {
                type: { type: 'string', enum: ['SLIDE', 'KEY_POINT', 'SECURITY_TIP', 'CHECKLIST', 'SUMMARY', 'QUESTION'] },
                title: { type: 'string', description: 'Pour SLIDE, KEY_POINT, SECURITY_TIP, CHECKLIST, SUMMARY' },
                content: { type: 'string', description: 'Pour SLIDE uniquement : texte en HTML simple (balises autorisées : p, b, strong, i, em, ul, ol, li, h2, h3, blockquote, a)' },
                body: { type: 'string', description: 'Pour KEY_POINT ou SECURITY_TIP : texte brut' },
                lines: { type: 'array', items: { type: 'string' }, description: 'Pour CHECKLIST : les lignes à cocher' },
                points: { type: 'array', items: { type: 'string' }, description: 'Pour SUMMARY : les points clés à retenir' },
                questionKind: { type: 'string', enum: ['SINGLE', 'MULTIPLE', 'TRUE_FALSE'], description: 'Pour QUESTION uniquement' },
                context: { type: 'string', description: 'Pour QUESTION : la mise en situation (2 à 4 phrases), affichée sous la question. Laisse vide pour une question sans situation.' },
                prompt: { type: 'string', description: 'Pour QUESTION : la question elle-même, courte (moins de 150 caractères), par exemple « Que faites-vous ? »' },
                options: {
                  type: 'array',
                  description: 'Pour QUESTION de type SINGLE ou MULTIPLE : entre 2 et 6 réponses possibles',
                  items: { type: 'object', properties: { text: { type: 'string' }, correct: { type: 'boolean' } }, required: ['text', 'correct'] },
                },
                correctAnswer: { type: 'boolean', description: 'Pour QUESTION de type TRUE_FALSE uniquement : true (Vrai) ou false (Faux)' },
                explanationCorrect: { type: 'string', description: 'Pour QUESTION : pourquoi la bonne réponse est la bonne' },
                explanationIncorrect: { type: 'string', description: 'Pour QUESTION : ce qu’il fallait repérer à la place' },
              },
              required: ['type'],
            },
          },
        },
        required: ['title', 'items'],
      },
    },
  },
  required: ['title', 'sections'],
};
