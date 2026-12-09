/*
 * Pictures for answers and words, used by every demo.
 *
 * These are emoji, which every phone and tablet can already draw, so the prototype needs no image files.
 * A real product would use a proper symbol set made for communication aids (see the README).
 *
 * TB_Picture(text) looks for an exact match first, then for any keyword inside the text.
 * To change a picture, edit the lists below. To add a phrase, add a line to EXACT.
 */
(function () {
  var EXACT = {
    // Asking for a drink
    "i'm thirsty": '🥤', "i'm hungry": '🍽️', 'i need a break': '⏸️',
    'water, please': '💧', 'juice, please': '🧃', 'milk, please': '🥛',
    'a banana, please': '🍌', 'some crackers, please': '🍘', 'yogurt, please': '🥣',
    'i want quiet time': '🤫', 'i want to lie down': '🛏️', 'can we go outside?': '🌳',
    // Answering the teacher
    'the penguins': '🐧', 'the parrots': '🦜', 'the pandas': '🐼',
    'they waddle when they walk': '🚶', 'they were swimming': '🏊', 'they were funny': '😄',
    'they were so loud': '📢', 'they had bright colours': '🌈', 'one said hello': '👋',
    'they were eating bamboo': '🎋', 'they were sleeping': '😴', 'they were fluffy': '☁️',
    // Telling a joke
    'something hurts': '🤕', "i'm tired": '😴', 'i want to go home': '🏠',
    'i want to tell a joke': '😂', 'look at that!': '👀', 'i have a question': '❓',
    "why did the banana go to the doctor? it wasn't peeling well!": '🍌',
    'what do you call a sleeping dinosaur? a dino-snore!': '🦕', 'knock knock': '🚪',
    "there's a bird outside": '🐦', "it's snowing": '❄️', 'a big truck': '🚚',
    'when is lunch?': '🥪', 'can i go outside?': '🌳', 'who is coming today?': '🧑‍🤝‍🧑',
    'my tummy hurts': '🤢', 'my head hurts': '🤕', 'my leg hurts': '🦵',
    'i want a cuddle': '🤗', 'turn the lights down': '💡', 'can we leave soon?': '🚪',
    'i miss my dog': '🐶', 'it is too loud here': '🙉',
    // Playing with a friend
    "let's play a board game": '🎲', "let's build with blocks": '🧱', "let's watch a show": '📺',
    'you go first': '👉', 'my turn!': '🙋', 'i want the red piece': '🔴',
    'make it really tall': '🏗️', "let's build a castle": '🏰', 'knock it down!': '💥',
    'the one with the dogs': '🐶', 'something funny': '😄', 'you pick': '👉',
    // Something is uncomfortable
    "i'm uncomfortable": '😣', "i'm cold": '🥶', "i'm bored": '🥱',
    'please move me in my chair': '🪑', 'my strap is too tight': '😖', 'i need the toilet': '🚽',
    'i want my blanket': '🛌', 'close the window, please': '🪟', 'i want my sweater': '🧥',
    'can we do something else?': '🔄', 'i want some music': '🎵', 'read me a story': '📖',
    // How was your day?
    'it was good': '👍', 'it was hard': '😓', 'it was funny': '😄',
    'i painted a picture': '🎨', 'i played with sam': '🧒', 'we had music class': '🎵',
    'i was tired': '😴', 'it was too noisy': '🙉', 'nobody understood me': '😔',
    'my teacher wore a silly hat': '🎩', 'sam told a joke': '😂', 'a bird flew into class': '🐦',
    // Sentence builder: starters
    'i want': '🙋', 'i feel': '💭', 'can we': '🙏', 'i like': '❤️', 'please': '🙏', 'where is': '🔍',
    "i don't want": '🙅', 'look at': '👀', 'thank you': '😊', 'hi': '👋',
    // Sentence builder: words
    'now': '⏱️', 'today': '📅', 'with you': '🫵', 'again': '🔁', 'too': '➕', 'to play': '🧸', 'play': '🧸',
    'to eat': '🍽️', 'a drink': '🥤', 'to go': '➡️', 'go': '➡️', 'to see': '👀', 'my': '🫳', 'a hug': '🤗',
    'to rest': '🛋️', 'more': '➕', 'that': '👉', 'this': '👇', 'to stop': '✋', 'stop': '✋',
    'happy': '😊', 'tired': '😴', 'sad': '😢', 'hungry': '🍽️', 'sick': '🤒', 'excited': '🤩', 'scared': '😨', 'bored': '🥱',
    'read a story': '📖', 'watch a show': '📺', 'call': '📞', 'you': '🫵', 'the music': '🎵', 'music': '🎵', 'this game': '🎮', 'a game': '🎲',
    'help me': '🆘', 'wait': '⏳', 'come here': '🫴', 'say it again': '🔁', 'move me': '🪑',
    'mom': '👩', 'dad': '👨', 'grandma': '👵', 'my friend': '🧒', 'the dog': '🐶', 'dog': '🐶', 'me': '🙋', 'everyone': '👨‍👩‍👧',
    'so much': '💖', 'for helping': '🤝', 'with': '🤝', 'outside': '🌳', 'a snack': '🍪', 'fruit': '🍎', 'pasta': '🍝',
    'something else': '🔄', 'home': '🏠', 'to the park': '🛝', 'to bed': '🛏️', 'to school': '🏫',
    'tablet': '📱', 'blanket': '🛌', 'book': '📖', 'toy': '🧸', 'chair': '🪑',
    'water': '💧', 'of water': '💧', 'food': '🍽️', 'time': '⏰', 'of juice': '🧃', 'of milk': '🥛',
    // Controls
    'none of these': '❌', 'more words': '➡️', 'say it': '🔊', 'undo last word': '↩️', 'start over': '🗑️',
    // Test mode
    'sun': '☀️', 'ball': '⚽', 'moon': '🌙', 'fish': '🐟'
  };
  // Used when there is no exact match, for example a phrase a family adds later. First keyword found wins.
  var KEYWORDS = [['water', '💧'], ['juice', '🧃'], ['milk', '🥛'], ['eat', '🍽️'], ['hungry', '🍽️'], ['drink', '🥤'], ['thirsty', '🥤'],
    ['hurt', '🤕'], ['pain', '🤕'], ['sick', '🤒'], ['toilet', '🚽'], ['tired', '😴'], ['sleep', '😴'], ['bed', '🛏️'], ['cold', '🥶'], ['hot', '🥵'],
    ['happy', '😊'], ['sad', '😢'], ['scared', '😨'], ['funny', '😄'], ['joke', '😂'], ['play', '🧸'], ['game', '🎲'], ['music', '🎵'],
    ['story', '📖'], ['book', '📖'], ['show', '📺'], ['outside', '🌳'], ['park', '🛝'], ['home', '🏠'], ['school', '🏫'],
    ['dog', '🐶'], ['cat', '🐱'], ['bird', '🐦'], ['mom', '👩'], ['dad', '👨'], ['friend', '🧒'], ['help', '🆘'], ['stop', '✋'],
    ['yes', '✅'], ['no', '❌'], ['more', '➕'], ['hello', '👋'], ['hi', '👋'], ['thank', '😊'], ['please', '🙏']];

  window.TB_Picture = function (text) {
    var key = String(text || '').toLowerCase().trim();
    if (EXACT[key]) return EXACT[key];
    var words = ' ' + key.replace(/[^a-z' ]/g, ' ') + ' ';
    for (var i = 0; i < KEYWORDS.length; i++) if (words.indexOf(' ' + KEYWORDS[i][0]) >= 0) return KEYWORDS[i][1];
    return '';
  };
  // A name a family has added: a simple person picture.
  window.TB_PictureForName = function () { return '🧑'; };
})();
