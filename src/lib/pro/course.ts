// KyaCode Pro (/pro) : former des professionnels à l'intelligence artificielle, sans une ligne de code. Espace à part du
// parcours des élèves : on vouvoie, rien n'est verrouillé, et ces exercices ne comptent ni dans la progression ni dans le
// certificat des élèves. Les réponses « de l'intelligence artificielle » sont préparées ici : aucun appel à un vrai modèle.
// Fonctions pures : le serveur revérifie avec le même `judgePro` (verifyCompletions).
import { PRO_TOOLS } from "./tools";
import { ADVANCED } from "./agents";
import { JOBS } from "./jobs";
import { fold, has, without, type ProExercise, type ProModule } from "./kit";

export type { ProExercise, ProModule };

const TASK = /\b(ecri\w*|redige\w*|prepare\w*|propose\w*|fais|faites|cree\w*|resume\w*|transforme\w*|classe\w*|range\w*|reponds|repondez)\b/;

export const COMMON: ProModule[] = [
  {
    id: "comprendre",
    title: "Comprendre l’outil",
    goal: "Savoir ce qu’on peut lui confier, et ce qu’on garde pour soi.",
    minutes: 8,
    lesson: [
      "ChatGPT, Claude ou Gemini écrivent, mot après mot, la suite la plus probable d’un texte. Ils ont appris sur d’immenses quantités de textes, mais ils ne savent pas si une phrase est vraie.",
      "Ils sont donc très utiles pour rédiger, reformuler, résumer ou chercher des idées. Ils sont moins fiables sur un chiffre, une loi, un prix ou un événement local, et ils se trompent sur un ton très sûr.",
    ],
    points: [
      ["Fort", "Reformuler, résumer un texte donné, traduire, proposer des idées, préparer un premier jet."],
      ["À vérifier", "Les chiffres, les dates, les lois, les prix, les noms, les citations."],
      ["À garder", "Les décisions, les signatures, la responsabilité de ce qui part de chez vous."],
    ],
    exercises: [
      {
        kind: "sort",
        id: "pro-comprendre-1",
        title: "À qui confier quoi ?",
        text: ["Une matinée ordinaire dans une petite entreprise de Brazzaville. Rangez chaque tâche."],
        cats: ["Je peux la confier", "Je vérifie de près", "Je la garde"],
        items: [
          { t: "Reformuler un mail trop sec", cat: 0, why: "Le texte vient de vous : il suffit de le relire." },
          { t: "Trouver dix idées de slogan", cat: 0, why: "Une idée n’est ni vraie ni fausse. Vous choisissez." },
          { t: "Donner le taux actuel d’une taxe", cat: 1, why: "Un taux change. Seule la source officielle fait foi." },
          { t: "Additionner les 40 lignes d’une facture", cat: 1, why: "Elle peut se tromper dans un calcul. Un tableur est plus sûr." },
          { t: "Choisir la personne à licencier", cat: 2, why: "Une décision sur une personne se prend et s’assume entre humains." },
          { t: "Autoriser un paiement fournisseur", cat: 2, why: "Celui qui autorise engage l’entreprise." },
        ],
        win: "Retenez la règle : plus une erreur coûte cher, plus l’humain reste près de la tâche.",
      },
      {
        kind: "pick",
        view: "doc",
        id: "pro-comprendre-2",
        title: "Une réponse très sûre d’elle",
        text: ["Vous avez demandé des conseils pour un voyage d’affaires à Pointe-Noire. Touchez les phrases à vérifier avant de vous y fier."],
        docTitle: "Réponse de l’intelligence artificielle",
        items: [
          { t: "Voici quelques conseils pour votre voyage à Pointe-Noire.", why: "Une simple introduction." },
          { t: "Un vol part de Brazzaville tous les jours à 7 h 15.", ok: true, why: "Un horaire précis : à vérifier auprès de la compagnie." },
          { t: "Emportez une copie de vos documents et un chargeur.", why: "Un conseil de bon sens." },
          { t: "L’hôtel Océan Bleu propose la nuit à 45 000 FCFA.", ok: true, why: "L’hôtel et son prix sont peut-être inventés. Appelez." },
          { t: "Confirmez vos rendez-vous la veille.", why: "Un conseil de bon sens." },
          { t: "Selon une étude, 82 % des réunions y commencent en retard.", ok: true, why: "Quelle étude ? Un pourcentage sans source ne vaut rien." },
        ],
        win: "Horaires, prix, pourcentages : dès que c’est précis, on vérifie.",
      },
      {
        kind: "pick",
        view: "cards",
        id: "pro-comprendre-3",
        title: "Vrai ou idée reçue ?",
        text: ["Cochez seulement ce qui est vrai."],
        items: [
          { t: "Elle peut citer un livre ou une loi qui n’existe pas.", ok: true, why: "Elle écrit ce qui ressemble à une référence, sans toujours en avoir une." },
          { t: "Si c’est bien écrit, c’est juste.", why: "Elle écrit toujours bien, même quand elle se trompe." },
          { t: "La même question peut donner deux réponses différentes.", ok: true, why: "C’est normal : il y a une part de hasard dans ce qu’elle écrit." },
          { t: "Elle connaît les dossiers de mon entreprise.", why: "Seulement ce que vous lui donnez, ou ce qu’on a relié à l’outil." },
          { t: "Je reste responsable de ce que j’envoie.", ok: true, why: "Pour votre client, le message vient de vous." },
          { t: "Elle prévient toujours quand elle ne sait pas.", why: "Souvent, elle répond quand même." },
        ],
        win: "Vous connaissez ses forces et ses limites. La suite : bien lui parler.",
      },
    ],
    real: {
      text: "Posez à votre outil une question dont vous connaissez parfaitement la réponse, sur votre quartier ou votre métier. Comptez les erreurs.",
      prompt: "Présente en 8 lignes le quartier [votre quartier], à [votre ville] : ses rues principales, ses commerces connus et son histoire.",
    },
  },
  {
    id: "demander",
    title: "Bien demander",
    goal: "Obtenir une réponse utile du premier coup, ou du deuxième.",
    minutes: 10,
    lesson: [
      "Une demande vague donne une réponse vague. Parlez à l’outil comme à un nouveau collègue très rapide, qui ne connaît ni votre entreprise ni vos clients.",
      "Si la réponse ne convient pas, ne recommencez pas de zéro. Dites ce qui doit changer, et ce qu’il faut garder.",
    ],
    points: [
      ["La tâche", "« Écris un mail de relance », pas « aide-moi »."],
      ["Le contexte", "Pour qui, pourquoi, ce qui s’est passé."],
      ["Le ton", "Ferme, chaleureux, officiel…"],
      ["Le format", "Un mail de 6 lignes, un tableau, une liste."],
      ["Un exemple", "Un ancien texte que vous aimez, sans données privées."],
    ],
    exercises: [
      {
        kind: "pick",
        view: "cards",
        id: "pro-demander-1",
        title: "Composer une bonne demande",
        text: ["Vous devez relancer un client qui n’a pas payé. Cochez les phrases utiles pour construire votre demande, puis vérifiez : la réponse dépend de votre choix."],
        items: [
          { t: "Écris un mail de relance pour une facture impayée.", ok: true, why: "La tâche, claire." },
          { t: "Le client est fidèle, et la facture de 350 000 FCFA a 15 jours de retard.", ok: true, why: "Le contexte change tout le message." },
          { t: "Le ton est ferme mais courtois.", ok: true, why: "Sans le ton, vous risquez trop dur ou trop mou." },
          { t: "Six lignes au maximum, avec un objet.", ok: true, why: "Le format évite un texte trop long." },
          { t: "Fais de ton mieux, tu es la meilleure !", why: "Gentil, mais cela ne lui apprend rien." },
          { t: "Fais court, mais très complet et détaillé.", why: "Deux consignes qui se contredisent." },
        ],
        reply: (p) => {
          const on = (i: number) => p.includes(i);
          if (!on(0)) return "Bonjour ! Que souhaitez-vous que j’écrive ?";
          if (!on(1)) return "Objet : facture impayée\nMadame, Monsieur,\nSauf erreur de notre part, votre facture n° [numéro] de [montant] reste impayée…\n(Elle ne connaît ni le montant, ni le client.)";
          if (!on(2)) return "Objet : DERNIER AVERTISSEMENT\nVous devez 350 000 FCFA depuis 15 jours. Payez immédiatement.\n(Un client fidèle n’apprécierait pas.)";
          if (!on(3)) return "Cher client, depuis de nombreuses années, nous avons le plaisir de travailler avec vous… (suivent trois pages)";
          return "Objet : votre facture de 350 000 FCFA\nBonjour,\nVotre facture de 350 000 FCFA est arrivée à échéance il y a 15 jours.\nVous êtes un client fidèle : il s’agit sans doute d’un oubli.\nMerci de la régler cette semaine, ou de nous appeler en cas de difficulté.\nCordialement,";
        },
        win: "Tâche, contexte, ton, format : quatre phrases, et le mail est presque prêt.",
      },
      {
        kind: "pick",
        view: "cards",
        id: "pro-demander-2",
        title: "Ce qui manque",
        text: ["Un collègue a demandé : « Fais-moi le texte d’une affiche pour notre journée portes ouvertes. » Cochez ce qu’il faut ajouter."],
        items: [
          { t: "À qui s’adresse l’affiche", ok: true, why: "On ne parle pas pareil à des lycéens et à des entreprises." },
          { t: "La date, l’heure et le lieu", ok: true, why: "Sans eux, elle laissera des trous, ou les inventera." },
          { t: "Le nombre de mots", ok: true, why: "Une affiche se lit en quelques secondes." },
          { t: "La marque de son ordinateur", why: "Aucun rapport avec le texte." },
          { t: "Ce que les visiteurs pourront faire sur place", ok: true, why: "C’est la raison de venir." },
          { t: "L’heure à laquelle il écrit", why: "Aucun rapport avec le texte." },
        ],
        win: "Avant d’envoyer une demande, posez-vous la question : un nouveau collègue aurait-il tout ce qu’il lui faut ?",
      },
      {
        kind: "write",
        id: "pro-demander-3",
        title: "Votre première vraie demande",
        text: ["Votre boutique de Poto-Poto organise une soirée pour ses clients fidèles, le vendredi 22 janvier à 18 h. Écrivez la demande que vous feriez à l’outil pour obtenir le message d’invitation."],
        placeholder: "Écris…",
        checks: [
          has("La tâche : un message ou une invitation à écrire", /\b(ecri\w*|redige\w*|prepare\w*|propose\w*|fais|faites|cree\w*)\b.*(invitation|message|mail|texte|courrier|sms)/, "Commencez par « Écris un message d’invitation… »."),
          has("À qui : les clients fidèles", /client/, "Dites à qui s’adresse le message."),
          { label: "Quand : vendredi 22 janvier, 18 h", tip: "Donnez le jour et l’heure, sinon elle les inventera.", test: (t) => /\b22/.test(t) && /\b18/.test(t) },
          has("Le ton", /\b(ton|chaleureu\w*|amical\w*|convivial\w*|poli\w*|courtois\w*|simple\w*|elegant\w*|professionnel\w*|joyeu\w*|sympathique\w*|respectueu\w*)\b/, "Précisez le ton : chaleureux, élégant…"),
          has("Le format ou la longueur", /\b(lignes?|mots|phrases?|court\w*|bref|breve|paragraphes?|objet|whatsapp|sms|caracteres)\b/, "Précisez la longueur : « 5 lignes au maximum »."),
        ],
        model: "Écris un message d’invitation pour les clients fidèles de notre boutique de Poto-Poto. Nous organisons une soirée le vendredi 22 janvier à 18 h. Le ton est chaleureux. Cinq lignes au maximum, pour WhatsApp.",
        reply: "Bonjour !\nVous faites partie de nos clients fidèles, et nous voulons vous dire merci.\nRejoignez-nous à la boutique de Poto-Poto le vendredi 22 janvier à 18 h.\nUne soirée simple, entre nous.\nNous comptons sur vous !",
        win: "Elle avait tout ce qu’il fallait : regardez, il n’y a presque rien à corriger.",
      },
      {
        kind: "pick",
        view: "cards",
        id: "pro-demander-4",
        title: "La réponse ne convient pas",
        text: ["Le texte proposé est trop long et tutoie vos clients. Cochez les bonnes façons de continuer."],
        items: [
          { t: "« Raccourcis à 5 lignes et garde la date. »", ok: true, why: "Elle sait quoi changer, et quoi garder." },
          { t: "« C’est nul, recommence. »", why: "Elle ne sait pas ce qui vous gêne : elle changera au hasard." },
          { t: "« Vouvoie le client, sans changer le reste. »", ok: true, why: "Une correction précise." },
          { t: "« Tu es sûre ? »", why: "Elle risque de s’excuser et de changer une chose juste." },
          { t: "« Remplace le premier paragraphe par une phrase simple. »", ok: true, why: "Elle sait où agir, et comment." },
        ],
        win: "Corriger, c’est dire précisément quoi changer. Deux ou trois échanges suffisent souvent.",
      },
    ],
    real: {
      text: "Prenez un message que vous devez vraiment écrire cette semaine, et remplissez ce modèle.",
      prompt: "Écris [mail, message, courrier] pour [destinataire].\nContexte : [ce qui s’est passé].\nBut : [ce que la personne doit faire après l’avoir lu].\nTon : [chaleureux, ferme, officiel].\nFormat : [longueur].\nS’il te manque une information, demande-la-moi au lieu de l’inventer.",
    },
  },
  {
    id: "ecrire",
    title: "Écrire au travail",
    goal: "Mails, courriers, comptes rendus : aller vite sans perdre sa voix.",
    minutes: 10,
    lesson: [
      "Le premier jet vient de l’outil, la dernière version vient de vous. Votre lecteur doit reconnaître votre façon d’écrire.",
      "Relisez avec trois questions. Est-ce vrai ? Ai-je le droit de promettre cela ? Est-ce que je le dirais ainsi, en face ?",
    ],
    points: [
      ["Mail", "Un seul sujet, un objet clair, une action attendue."],
      ["Compte rendu", "Les décisions, qui fait quoi, pour quand."],
      ["Courrier officiel", "Les formules d’usage et des pièces jointes exactes."],
    ],
    exercises: [
      {
        kind: "pick",
        view: "doc",
        id: "pro-ecrire-1",
        title: "Répondre à une cliente mécontente",
        text: ["Voici le brouillon proposé. Touchez les phrases à retirer ou à changer avant l’envoi."],
        source: { title: "Ce que vous savez", lines: ["La table de Mme Mabiala devait arriver mardi.", "Le camion est tombé en panne.", "Une nouvelle livraison est prévue vendredi matin.", "Seul le directeur peut décider d’un remboursement."] },
        docTitle: "Brouillon",
        items: [
          { t: "Bonjour Madame Mabiala,", why: "Très bien." },
          { t: "Nous comprenons votre frustration immense, totale et infinie.", ok: true, why: "Exagéré : elle pensera que vous vous moquez d’elle." },
          { t: "Votre table devait arriver mardi, et nous vous prions de nous excuser.", why: "Vrai, simple et poli." },
          { t: "Vous recevrez un remboursement intégral sous 24 heures.", ok: true, why: "Une promesse que vous n’avez pas le droit de faire." },
          { t: "Une nouvelle livraison est prévue vendredi matin.", why: "C’est bien ce qui est prévu." },
          { t: "Selon l’article 14 de nos conditions, vous auriez dû nous appeler.", ok: true, why: "Un article inventé, et un reproche à la cliente." },
        ],
        win: "Une promesse écrite engage l’entreprise, même si elle vient d’une machine.",
      },
      {
        kind: "write",
        id: "pro-ecrire-2",
        title: "Des notes au compte rendu",
        text: ["Vous sortez de réunion avec ces notes. Écrivez la demande qui donnera un compte rendu utile. Inutile de recopier les notes : on suppose qu’elles sont collées en dessous."],
        source: { title: "Vos notes", lines: ["présents : Grâce, Junior, Papa Mabiala", "site internet en retard, Junior finit les photos pour le 10", "budget affiche ok, 80 000", "Grâce appelle l’imprimeur lundi", "prochaine réunion ?? à fixer"] },
        placeholder: "À partir des notes ci-dessous…",
        checks: [
          has("La tâche : un compte rendu", /compte.?rendu|resum|synthese/, "Demandez un « compte rendu »."),
          has("Les décisions prises", /decision|decide/, "Demandez la liste des décisions."),
          has("Qui fait quoi", /\bqui\b|responsable|personne|action|tache/, "Demandez qui est responsable de chaque action."),
          has("Pour quand", /quand|date|delai|echeance/, "Demandez la date de chaque action."),
          has("Ne rien inventer", /invent|n'ajoute|sans ajouter|signale|manqu|a confirmer|a completer/, "La date de la prochaine réunion manque. Dites-lui de signaler ce qui manque, sans l’inventer."),
        ],
        model: "À partir des notes ci-dessous, écris un compte rendu d’une demi-page : d’abord les décisions, puis un tableau qui fait quoi et pour quelle date. N’invente rien : écris « à confirmer » quand une information manque.",
        reply: "Décision : le budget de l’affiche (80 000 FCFA) est validé.\n\nJunior : finir les photos du site, pour le 10\nGrâce : appeler l’imprimeur, lundi\n\nProchaine réunion : date à confirmer",
        win: "« À confirmer » vaut mieux qu’une date inventée. Cette consigne sert partout.",
      },
      {
        kind: "write",
        id: "pro-ecrire-3",
        title: "À vous d’écrire",
        text: ["Cette fois, sans l’outil : vous devez garder la main. Reportez le rendez-vous de mardi avec M. Okemba à jeudi 10 h, et demandez-lui de confirmer."],
        placeholder: "Bonjour Monsieur Okemba,",
        checks: [
          has("Une formule de politesse", /bonjour|bonsoir|cher |monsieur/, "Saluez M. Okemba."),
          has("Le rendez-vous de mardi", /mardi/, "Rappelez de quel rendez-vous il s’agit."),
          { label: "Le nouveau créneau : jeudi 10 h", tip: "Donnez le jour et l’heure.", test: (t) => /jeudi/.test(t) && /\b(10 ?h|10 ?:|10 heures|dix heures)/.test(t) },
          has("Une excuse ou un regret", /excus|desol|regret|pardon|malheureusement/, "Un mot d’excuse : c’est vous qui changez la date."),
          has("Demander sa réponse", /confirm|convien|disponib|reponse|\?/, "Terminez par une question claire."),
          without("Le vouvoiement", /\b(tu|toi|ton|ta|tes)\b/, "Gardez le « vous »."),
        ],
        model: "Bonjour Monsieur Okemba,\nJe vous prie de m’excuser, je dois reporter notre rendez-vous de mardi.\nSeriez-vous disponible jeudi à 10 h ?\nMerci de me confirmer ce créneau.\nCordialement,",
        win: "Pour un message aussi court, écrire soi-même est souvent plus rapide que demander.",
      },
      {
        kind: "sort",
        id: "pro-ecrire-4",
        title: "Le bon ton pour la bonne personne",
        text: ["L’outil écrit dans tous les tons, à vous de choisir. À qui envoyer chaque phrase ?"],
        cats: ["Un collègue", "Un client", "Une administration"],
        items: [
          { t: "Salut Junior, tu peux m’envoyer le fichier avant midi ?", cat: 0, why: "Direct et familier." },
          { t: "Votre commande est prête, vous pouvez la retirer dès demain.", cat: 1, why: "Clair, poli, utile." },
          { t: "J’ai l’honneur de solliciter de votre haute bienveillance un agrément.", cat: 2, why: "La formule d’usage d’une demande officielle." },
          { t: "On se voit à 14 h en salle 2 pour le planning.", cat: 0, why: "Une consigne interne." },
          { t: "Merci de votre confiance. Nous restons à votre écoute.", cat: 1, why: "Une fin de message commerciale." },
          { t: "Veuillez trouver ci-joint les pièces du dossier de demande.", cat: 2, why: "On annonce les pièces d’un dossier." },
        ],
        win: "Dites toujours à l’outil qui va lire : c’est le moyen le plus simple d’obtenir le bon ton.",
      },
    ],
    real: {
      text: "Donnez à votre outil un texte que vous avez écrit (sans données privées) pour qu’il apprenne votre style.",
      prompt: "Voici un message que j’ai écrit :\n[votre texte]\n\nDécris mon style en 4 points. Puis écris dans ce style un message pour [destinataire] afin de [but].",
    },
  },
  {
    id: "documents",
    title: "Documents et chiffres",
    goal: "Résumer, comparer et mettre en tableau sans erreur cachée.",
    minutes: 10,
    lesson: [
      "Donnez-lui le document et demandez-lui de ne s’appuyer que dessus. Elle se trompe beaucoup moins que lorsqu’elle répond de mémoire.",
      "Pour les calculs, demandez-lui plutôt la formule à mettre dans votre tableur. Le tableur calcule juste, et vous pouvez contrôler.",
    ],
    points: [
      ["Résumer", "« En 5 points, uniquement d’après ce texte. »"],
      ["Comparer", "« Fais un tableau des différences entre ces deux offres. »"],
      ["Calculer", "« Donne-moi la formule Excel », puis faites un essai à la main."],
    ],
    exercises: [
      {
        kind: "pick",
        view: "doc",
        id: "pro-documents-1",
        title: "Un résumé fidèle ?",
        text: ["Comparez le résumé au contrat, et touchez les phrases fausses ou ajoutées."],
        source: { title: "Contrat de location", lines: ["Loyer : 250 000 FCFA par mois, à payer avant le 5.", "Caution : deux mois de loyer.", "Préavis de départ : trois mois.", "Entretien du climatiseur : à la charge du locataire."] },
        docTitle: "Résumé",
        items: [
          { t: "Le loyer est de 250 000 FCFA par mois.", why: "C’est écrit dans le contrat." },
          { t: "Il se paie avant le 15 du mois.", ok: true, why: "Le contrat dit : avant le 5." },
          { t: "La caution est de 500 000 FCFA.", why: "Deux mois à 250 000 : c’est juste." },
          { t: "Le préavis est de trois mois.", why: "C’est écrit dans le contrat." },
          { t: "Le propriétaire entretient le climatiseur.", ok: true, why: "C’est l’inverse : c’est le locataire." },
          { t: "Le loyer augmente de 5 % par an.", ok: true, why: "Le contrat n’en parle pas. C’est ajouté." },
        ],
        win: "Un résumé peut se tromper, inverser ou ajouter. Gardez toujours l’original à côté.",
      },
      {
        kind: "pick",
        view: "doc",
        id: "pro-documents-2",
        title: "Le devis qui ne tombe pas juste",
        text: ["L’outil a calculé ce devis. Sortez votre calculatrice et touchez les lignes fausses."],
        docTitle: "Devis de fournitures (FCFA)",
        items: [
          { t: "Ramettes de papier : 10 × 3 500 = 35 000", why: "Le compte est bon." },
          { t: "Cartouches d’encre : 4 × 22 500 = 90 000", why: "Le compte est bon." },
          { t: "Chemises cartonnées : 25 × 400 = 12 000", ok: true, why: "25 × 400 = 10 000." },
          { t: "Stylos : 50 × 150 = 7 500", why: "Le compte est bon." },
          { t: "Total : 147 000", ok: true, why: "35 000 + 90 000 + 10 000 + 7 500 = 142 500." },
        ],
        win: "Une ligne fausse et un total faux, dans un tableau impeccable. Les calculs vont dans un tableur.",
      },
      {
        kind: "write",
        id: "pro-documents-3",
        title: "Du désordre au tableau",
        text: ["Vos ventes arrivent par messages. Écrivez la demande qui les range dans un tableau. On suppose que les messages sont collés en dessous."],
        source: { title: "Messages reçus", lines: ["Lundi, vendu 3 sacs de ciment à un maçon, 18 000", "2 pots de peinture mardi, 14 000", "un client a pris 10 parpaings, je ne sais plus le prix", "mercredi : 1 brouette 35 000"] },
        placeholder: "Range ces messages…",
        checks: [
          has("Un tableau", /tableau|excel|csv|colonne/, "Demandez un tableau."),
          { label: "Au moins deux colonnes nommées", tip: "Nommez les colonnes : date, produit, quantité, montant.", test: (t) => [/date|jour/, /produit|article/, /quantite|nombre/, /montant|prix|total/, /client/].filter((r) => r.test(t)).length >= 2 },
          has("Que faire quand une information manque", /manqu|vide|absent|inconnu|a completer|signale|invent|\?/, "Le prix des parpaings et leur date manquent. Que doit-elle écrire dans ces cases ?"),
        ],
        model: "Range les messages ci-dessous dans un tableau avec les colonnes : jour, produit, quantité, montant. Une ligne par vente. Si une information manque, écris « à compléter », n’invente rien.",
        reply: "Jour | Produit | Quantité | Montant\nLundi | Sacs de ciment | 3 | 18 000\nMardi | Pots de peinture | 2 | 14 000\nà compléter | Parpaings | 10 | à compléter\nMercredi | Brouette | 1 | 35 000",
        win: "Les trous restent visibles : vous savez exactement quoi demander au vendeur.",
      },
      {
        kind: "pick",
        view: "cards",
        id: "pro-documents-4",
        title: "Contrôler un calcul",
        text: ["Elle vous donne le total des ventes du mois. Cochez les bons contrôles."],
        items: [
          { t: "Refaire le total dans un tableur", ok: true, why: "Le contrôle le plus sûr." },
          { t: "Lui demander si elle est sûre", why: "Elle répondra oui, ou changera d’avis sans raison." },
          { t: "Comparer avec le mois précédent", ok: true, why: "Un total deux fois plus grand doit vous alerter." },
          { t: "Vérifier que toutes les lignes ont été lues", ok: true, why: "Sur un long document, elle peut en oublier." },
          { t: "Faire confiance, il y a deux chiffres après la virgule", why: "Être précis n’est pas être juste." },
        ],
        win: "Recalculer, comparer, compter les lignes : deux minutes qui évitent une mauvaise facture.",
      },
    ],
    real: {
      text: "Prenez un document public de plusieurs pages (un règlement, une notice). Demandez un résumé, puis contrôlez chaque point.",
      prompt: "Résume ce document en 5 points, uniquement d’après son contenu. Pour chaque point, indique la page ou recopie la phrase du document qui le prouve. Si une information n’y est pas, dis-le.",
    },
  },
  {
    id: "verifier",
    title: "Vérifier avant d’envoyer",
    goal: "Trouver l’erreur avant votre client.",
    minutes: 8,
    lesson: [
      "Les erreurs d’une intelligence artificielle ne se voient pas : pas de faute d’orthographe, pas d’hésitation. Il faut les chercher là où elles se cachent.",
      "Entraînez votre œil : les chiffres, les noms, les dates, les sources et les promesses. Tout le reste est du style.",
    ],
    points: [
      ["D’où vient ce chiffre ?", "De votre document, d’une source officielle, ou de nulle part ?"],
      ["Cette source existe-t-elle ?", "Ouvrez-la. Une source qu’on ne retrouve pas ne compte pas."],
      ["Qui peut confirmer ?", "Un dossier, une administration, la personne concernée."],
    ],
    exercises: [
      {
        kind: "pick",
        view: "doc",
        id: "pro-verifier-1",
        title: "La note pour le directeur",
        text: ["Votre seule demande : « Faut-il livrer plus vite ? » Vous n’avez donné aucun document. Touchez les affirmations que rien ne prouve."],
        docTitle: "Note",
        items: [
          { t: "Livrer plus vite peut être un argument face aux autres magasins.", why: "Une idée, présentée comme telle." },
          { t: "La livraison a progressé de 37,4 % au Congo en 2025, selon l’Institut mondial du commerce digital.", ok: true, why: "Chiffre très précis, institut introuvable." },
          { t: "Nos trois concurrents livrent en moins de 48 heures.", ok: true, why: "Elle ne connaît pas vos concurrents." },
          { t: "On pourrait commencer par un seul quartier.", why: "Une proposition, à discuter." },
          { t: "L’article 212 du Code du commerce impose une livraison sous 3 jours.", ok: true, why: "Une loi citée de mémoire se vérifie toujours." },
          { t: "Un essai d’un mois permettrait de mesurer le coût réel.", why: "Une proposition raisonnable." },
        ],
        win: "Les idées sont bonnes, les preuves sont inventées. Gardez les unes, retirez les autres.",
      },
      {
        kind: "pick",
        view: "doc",
        id: "pro-verifier-2",
        title: "Deux petites erreurs",
        text: ["Le mail est presque parfait. Comparez-le à la commande."],
        source: { title: "Bon de commande", lines: ["Commande n° 2148, Établissements Okemba", "12 chaises, total 480 000 FCFA", "Acompte versé : 200 000 FCFA", "Livraison : 18 décembre"] },
        docTitle: "Mail préparé",
        items: [
          { t: "Bonjour Monsieur Okemba,", why: "Le bon client." },
          { t: "Votre commande n° 2184 est prête.", ok: true, why: "C’est la commande 2148 : deux chiffres inversés." },
          { t: "Elle comprend 12 chaises, pour 480 000 FCFA.", why: "Comme sur le bon." },
          { t: "Après votre acompte, il reste 260 000 FCFA à régler.", ok: true, why: "480 000 − 200 000 = 280 000." },
          { t: "La livraison aura lieu le 18 décembre.", why: "Comme sur le bon." },
        ],
        win: "Pour un numéro ou un montant, comparez chiffre par chiffre avec l’original.",
      },
      {
        kind: "sort",
        id: "pro-verifier-3",
        title: "Où vérifier ?",
        text: ["Chaque information a sa bonne source. Rangez-les."],
        cats: ["Nos dossiers", "Une source officielle", "La personne concernée"],
        items: [
          { t: "Le solde d’un client", cat: 0, why: "Votre comptabilité le dit." },
          { t: "Le taux d’une taxe", cat: 1, why: "L’administration fiscale publie les taux." },
          { t: "La disponibilité de Mme Ngoma jeudi", cat: 2, why: "Elle seule le sait." },
          { t: "Le prix d’un de nos produits", cat: 0, why: "Votre tarif en vigueur." },
          { t: "La date limite d’une déclaration", cat: 1, why: "Elle est fixée par l’administration." },
          { t: "L’accord d’un client sur un nouveau délai", cat: 2, why: "Il doit vous le donner lui-même." },
        ],
        win: "L’outil n’est jamais la source. Il vous aide à écrire ce que vous avez vérifié.",
      },
      {
        kind: "write",
        id: "pro-verifier-4",
        title: "Demander une réponse vérifiable",
        text: ["Vous préparez un dossier sur l’ouverture d’un deuxième magasin. Écrivez une consigne qui rendra la réponse facile à contrôler."],
        placeholder: "Dans ta réponse…",
        checks: [
          has("Demander les sources", /source|reference|lien|d'ou vien|preuve/, "Demandez d’où vient chaque chiffre."),
          has("Séparer le sûr de l’incertain", /\bsur\b|\bsure\b|certain|incertain|hypothese|suppos|doute|opinion|confiance/, "Demandez de séparer ce qui est sûr de ce qui est supposé."),
          has("Permettre de dire « je ne sais pas »", /ne sais pas|ne sait pas|n'invente|sans inventer|ne pas inventer|dis-le|dis le|signale|a verifier|manqu/, "Autorisez-la à dire qu’elle ne sait pas."),
        ],
        model: "Dans ta réponse, sépare les faits certains des hypothèses. Donne la source de chaque chiffre. Si tu ne sais pas, dis-le, n’invente rien. Termine par la liste de ce que je dois vérifier.",
        reply: "Faits : aucun chiffre fourni sur vos ventes.\nHypothèses : un deuxième magasin double une partie des charges fixes.\nÀ vérifier par vous : le loyer du local, vos marges, le nombre de clients du quartier.",
        win: "La réponse est plus modeste, et bien plus utile. Vérifiez tout de même les sources : elle peut aussi en inventer.",
      },
    ],
    real: {
      text: "Reprenez une réponse que l’outil vous a déjà donnée, et demandez-lui de la contrôler. Puis vérifiez vous-même deux points.",
      prompt: "Relis ta réponse précédente comme un contrôleur sévère. Liste chaque chiffre, nom, date et loi, et dis pour chacun : donné par moi, connu avec certitude, ou à vérifier.",
    },
  },
  {
    id: "proteger",
    title: "Protéger les données",
    goal: "Se servir de l’outil sans exposer vos clients ni votre entreprise.",
    minutes: 8,
    lesson: [
      "Ce que vous collez dans un outil en ligne sort de votre entreprise. Selon l’outil et ses réglages, ce texte peut être conservé, ou servir à l’améliorer.",
      "Le réflexe est simple : remplacez les noms et les numéros par des étiquettes comme `[CLIENT]` ou `[MONTANT]`, puis remettez les vrais dans la version finale.",
      "La loi protège les données personnelles dans de nombreux pays, dont le Congo. Suivez aussi la règle de votre entreprise, et proposez-en une si elle n’existe pas.",
    ],
    points: [
      ["Jamais", "Mots de passe, codes secrets, pièces d’identité, données de santé."],
      ["À masquer", "Noms, téléphones, adresses, salaires, numéros de compte."],
      ["Sans risque", "Ce qui est déjà public, ou un modèle sans nom."],
    ],
    exercises: [
      {
        kind: "sort",
        id: "pro-proteger-1",
        title: "Je colle ou je ne colle pas ?",
        text: ["Vous êtes sur le point de coller ces éléments dans un outil en ligne."],
        cats: ["Je peux", "Je masque d’abord", "Jamais"],
        items: [
          { t: "Le texte de notre affiche, déjà dans la rue", cat: 0, why: "C’est déjà public." },
          { t: "Un modèle de lettre sans aucun nom", cat: 0, why: "Il n’y a personne dedans." },
          { t: "Une réclamation avec le nom et le téléphone du client", cat: 1, why: "Le problème suffit, pas la personne." },
          { t: "Le tableau des ventes avec les noms des clients", cat: 1, why: "Remplacez les noms par Client 1, Client 2…" },
          { t: "Le mot de passe de la messagerie", cat: 2, why: "Un mot de passe ne se partage pas, même avec un outil." },
          { t: "Le code Mobile Money de la caisse", cat: 2, why: "Avec lui, on peut vider la caisse." },
          { t: "La photo de la carte d’identité d’un client", cat: 2, why: "Elle peut servir à usurper son identité." },
        ],
        win: "Posez-vous la question : serais-je gêné si ce texte était lu par un inconnu ?",
      },
      {
        kind: "pick",
        view: "doc",
        id: "pro-proteger-2",
        title: "Masquer avant de coller",
        text: ["Vous voulez de l’aide pour répondre à ce message. Touchez tout ce qu’il faut masquer d’abord."],
        docTitle: "Message reçu",
        items: [
          { t: "Bonjour, je vous écris au sujet de ma commande.", why: "Rien de personnel." },
          { t: "Je m’appelle Merveille Nkounkou.", ok: true, why: "Un nom : écrivez [CLIENTE]." },
          { t: "J’ai reçu une table avec un pied cassé.", why: "C’est le problème à traiter : gardez-le." },
          { t: "Mon numéro est le 06 000 00 00.", ok: true, why: "Un téléphone : retirez-le." },
          { t: "J’habite au 14 de la rue Mbochi, à Moungali.", ok: true, why: "Une adresse : retirez-la." },
          { t: "J’ai payé depuis mon compte 30012 44871.", ok: true, why: "Un numéro de compte : retirez-le." },
          { t: "Je voudrais un échange cette semaine.", why: "C’est sa demande : gardez-la." },
        ],
        win: "Il reste la panne et la demande : c’est tout ce dont l’outil a besoin.",
      },
      {
        kind: "write",
        id: "pro-proteger-3",
        title: "La même demande, sans les données",
        text: ["Réécrivez cette demande pour obtenir la même lettre, sans rien révéler sur l’employé."],
        source: { title: "Demande à réécrire", lines: ["Écris une lettre à Destin Moukoko, matricule 4471, téléphone 05 111 22 33, qui gagne 320 000 FCFA, pour lui refuser son avance sur salaire."] },
        placeholder: "Écris une lettre à [EMPLOYÉ]…",
        checks: [
          has("La tâche : une lettre", /lettre|courrier|mail|message/, "Gardez ce que vous voulez obtenir."),
          has("Le sujet : refuser une avance", /avance/, "Gardez le sujet : l’avance sur salaire."),
          has("Le refus", /refus|pas possible|impossible|ne pouv|negati/, "Dites que la réponse est non."),
          without("Sans le nom", /destin\b|moukoko/, "Remplacez le nom par [EMPLOYÉ]."),
          without("Sans le matricule ni le téléphone", /4471|05 ?111|22 ?33/, "Retirez le matricule et le téléphone."),
          without("Sans le salaire", /320/, "Le salaire n’aide pas à écrire la lettre : retirez-le."),
        ],
        model: "Écris une lettre à [EMPLOYÉ] pour lui refuser une avance sur salaire. Le ton est respectueux. Propose un rendez-vous pour en parler. Dix lignes au maximum.",
        reply: "Bonjour [EMPLOYÉ],\nNous avons bien étudié votre demande d’avance sur salaire.\nNous ne pouvons pas y répondre favorablement ce mois-ci.\nNous vous proposons un rendez-vous pour en parler.\nCordialement,",
        win: "La lettre est aussi bonne, et personne n’a été exposé.",
      },
      {
        kind: "pick",
        view: "cards",
        id: "pro-proteger-4",
        title: "La règle de l’équipe",
        text: ["Votre directrice vous demande une règle d’usage pour l’équipe. Cochez ce que vous y mettez."],
        items: [
          { t: "Utiliser le compte choisi par l’entreprise", ok: true, why: "On sait où vont les données et quels réglages s’appliquent." },
          { t: "Relire tout document avant de l’envoyer", ok: true, why: "La personne qui envoie est responsable." },
          { t: "Coller le fichier clients complet, pour gagner du temps", why: "C’est exactement ce qu’il faut éviter." },
          { t: "Masquer les noms, les numéros et les salaires", ok: true, why: "Le réflexe de base." },
          { t: "Partager un seul mot de passe pour toute l’équipe", why: "On ne sait plus qui fait quoi, et il finit par circuler." },
          { t: "Prévenir aussitôt si une donnée privée a été collée", ok: true, why: "Plus on réagit tôt, plus on limite les dégâts." },
        ],
        win: "Quatre lignes suffisent. Une règle courte est une règle qu’on applique.",
      },
    ],
    real: {
      text: "Ouvrez les réglages de votre outil et cherchez ce qui concerne vos données : conservation, et utilisation pour améliorer le modèle. Puis proposez une règle à votre équipe.",
      prompt: "Aide-moi à écrire une règle d’usage de l’intelligence artificielle pour une équipe de [nombre] personnes dans [secteur]. Cinq points au maximum, en mots simples : ce qu’on peut faire, ce qu’on masque, ce qu’on ne donne jamais, qui relit, qui prévenir.",
    },
  },
];

/** Le texte écrit après une étiquette du projet (« Ma tâche : … »), jusqu'à la suivante. */
const FIELDS = ["ma tache", "ma demande a l'outil", "ce que je verifie", "ce que je ne donne pas"];
const field = (text: string, i: number) => {
  const t = text.replace(/ ?: ?/g, " : ");
  return (t.split(`${FIELDS[i]} :`)[1] ?? "").split(new RegExp(FIELDS.map((f) => `${f} :`).join("|")))[0].trim();
};

export const PROJECT: ProModule = {
  id: "projet",
  title: "Votre projet",
  goal: "Appliquer la méthode à une tâche de votre vrai travail.",
  minutes: 15,
  lesson: [
    "Choisissez une tâche que vous refaites souvent et qui vous prend du temps. Commencez petit : un seul type de mail vaut mieux que « toute la communication ».",
    "Vous allez écrire une fiche que vous pourrez garder, réutiliser et montrer à vos collègues.",
  ],
  points: [
    ["Une bonne première tâche", "Fréquente, sans danger si elle est ratée, facile à contrôler."],
    ["À éviter pour commencer", "Une décision sur une personne, un paiement, un conseil juridique ou médical."],
  ],
  exercises: [
    {
      kind: "write",
      id: "pro-projet-1",
      title: "Votre fiche de travail",
      text: ["Remplissez les quatre parties, sans donnée privée. Gardez les titres."],
      starter: "Ma tâche : \n\nMa demande à l’outil : \n\nCe que je vérifie : \n\nCe que je ne donne pas : \n",
      placeholder: "",
      checks: [
        { label: "Votre tâche, en une phrase", tip: "Décrivez la tâche en une phrase, après « Ma tâche : ».", test: (t) => field(t, 0).length >= 15 },
        { label: "Une demande complète (au moins 80 caractères)", tip: "Écrivez la demande telle que vous l’enverrez : tâche, contexte, ton, format.", test: (t) => field(t, 1).length >= 80 && TASK.test(field(t, 1)) },
        { label: "Ce que vous vérifiez avant d’envoyer", tip: "Les chiffres, les noms, les dates, les promesses : lesquels comptent ici ?", test: (t) => field(t, 2).length >= 15 },
        { label: "Ce que vous ne donnez pas à l’outil", tip: "Quelles données resteront chez vous ?", test: (t) => field(t, 3).length >= 10 },
      ],
      model: "Ma tâche : répondre chaque jour aux demandes de prix reçues par mail.\n\nMa demande à l’outil : Écris une réponse à une demande de prix pour [PRODUIT]. Le client est une petite entreprise. Le ton est chaleureux et professionnel. Huit lignes au maximum, avec une question à la fin.\n\nCe que je vérifie : le prix, le délai de livraison et le nom du client.\n\nCe que je ne donne pas : le nom, le téléphone et l’adresse du client.",
      win: "Votre fiche est prête. Copiez-la, essayez-la dès demain, et corrigez-la après chaque utilisation.",
    },
  ],
  real: {
    text: "Utilisez votre fiche pendant une semaine. Notez le temps gagné et les erreurs trouvées, puis améliorez la demande.",
    prompt: "Voici la demande que j’utilise souvent :\n[votre demande]\n\nVoici ce qui n’allait pas dans tes dernières réponses :\n[vos remarques]\n\nPropose une meilleure version de ma demande, et explique chaque changement en une phrase.",
  },
};

export { ADVANCED, JOBS };
/** Pour tout le monde, dans l'ordre conseillé : les six bases, puis les agents et l'automatisation. */
export const CORE: ProModule[] = [...COMMON, ...ADVANCED];
export const PRO_MODULES: ProModule[] = [...CORE, ...JOBS, PROJECT];
export const PRO_EXERCISES: ProExercise[] = PRO_MODULES.flatMap((m) => m.exercises);
/** Les adresses sous /pro (routes.ts). */
export const PRO_PAGES = [...PRO_MODULES.map((m) => m.id), ...PRO_TOOLS.map((t) => t.id), "certificat"];
export const MAX_PRO = 4000;

export const findProModule = (id: string | undefined) => PRO_MODULES.find((m) => m.id === id);
export const findProExercise = (id: string) => PRO_EXERCISES.find((e) => e.id === id);
/** Réussites et réponses de KyaCode Pro, rangées avec celles du parcours mais jamais comptées avec elles. */
export const isProId = (id: string) => id.startsWith("pro-");

type Done = Record<string, boolean>;
export const moduleDone = (m: ProModule, completed: Done) => m.exercises.every((e) => completed[e.id]);
/** Ce qu'il reste à finir avant l'attestation : le tronc commun, un métier au choix, le projet. */
export function remaining(completed: Done): string[] {
  const left = CORE.filter((m) => !moduleDone(m, completed)).map((m) => m.title);
  if (!JOBS.some((j) => moduleDone(j, completed))) left.push("Un métier au choix");
  if (!moduleDone(PROJECT, completed)) left.push(PROJECT.title);
  return left;
}

// Réponses gardées dans `code` : cases cochées « 0,2,3 » (pick), une catégorie par élément « 0,-,2 » (sort), le texte (write).
export const picked = (answer: string): number[] => answer.split(",").filter((x) => /^\d+$/.test(x)).map(Number);
export const sorted = (answer: string, n: number): (number | null)[] => {
  const parts = answer.split(",");
  return Array.from({ length: n }, (_, i) => (/^\d+$/.test(parts[i] ?? "") ? Number(parts[i]) : null));
};

/** `marks` : pick et sort, vrai ou faux pour chaque élément répondu ; write, chaque point de la liste. */
export type ProVerdict = { ok: boolean; message: string; marks: (boolean | null)[] };

export function judgePro(ex: ProExercise, answer: string): ProVerdict {
  if (ex.kind === "pick") {
    const sel = new Set(picked(answer));
    const marks = ex.items.map((it, i) => (sel.has(i) ? !!it.ok : null));
    const extra = marks.filter((m) => m === false).length;
    const missing = ex.items.filter((it, i) => it.ok && !sel.has(i)).length;
    if (!sel.size) return { ok: false, message: "Choisissez au moins une réponse.", marks };
    if (!extra && !missing) return { ok: true, message: ex.win, marks };
    const parts = [extra && (extra > 1 ? `${extra} choix sont en trop` : "1 choix est en trop"), missing && (missing > 1 ? `il en manque ${missing}` : "il en manque 1")].filter(Boolean).join(", et ");
    return { ok: false, message: `Pas encore : ${parts}.`, marks };
  }
  if (ex.kind === "sort") {
    const got = sorted(answer, ex.items.length);
    const marks = got.map((c, i) => (c === null ? null : c === ex.items[i].cat));
    if (got.includes(null)) return { ok: false, message: "Rangez chaque élément avant de vérifier.", marks: marks.map(() => null) };
    const wrong = marks.filter((m) => !m).length;
    return wrong ? { ok: false, message: wrong > 1 ? `${wrong} éléments sont mal rangés.` : "Un élément est mal rangé.", marks } : { ok: true, message: ex.win, marks };
  }
  const t = fold(answer);
  const marks = ex.checks.map((c) => t.length > 0 && c.test(t));
  if (t.length < 25) return { ok: false, message: "Écrivez une ou deux phrases complètes.", marks };
  const miss = ex.checks.find((_, i) => !marks[i]);
  return miss ? { ok: false, message: miss.tip, marks } : { ok: true, message: ex.win, marks };
}

/** Une bonne réponse, sous la forme gardée dans `code`. */
export function solutionOf(ex: ProExercise): string {
  if (ex.kind === "pick") return ex.items.flatMap((it, i) => (it.ok ? [i] : [])).join(",");
  if (ex.kind === "sort") return ex.items.map((it) => it.cat).join(",");
  return ex.model;
}

/**
 * Les modules s'ouvrent par étapes : les huit modules communs l'un après l'autre, puis les métiers, puis le projet (un métier
 * au moins). Rend ce qu'il faut terminer avant, ou null si le module est ouvert. Un module déjà terminé le reste.
 */
export function lockedBy(mod: ProModule, completed: Record<string, boolean>): { to: string; title: string } | null {
  if (moduleDone(mod, completed)) return null;
  const at = CORE.indexOf(mod);
  const before = (at < 0 ? CORE : CORE.slice(0, at)).find((m) => !moduleDone(m, completed));
  if (before) return { to: `pro/${before.id}`, title: before.title };
  return mod === PROJECT && !JOBS.some((j) => moduleDone(j, completed)) ? { to: "pro", title: "un métier au choix" } : null;
}
