'use strict';

function fix(draft) {
  const id = draft.topic_id;
  const lesson = draft.generated.lesson;
  let questionReview = false;
  const sources = [];
  if (id === 'b3_science_5_2_1') {
    lesson.chunks = [
      { heading: 'Skin conditions need suitable care', paragraphs: [
        '<p>Ringworm is caused by a fungus; scabies is caused by tiny mites. Rashes have different causes, and not every rash is infectious. A health professional can help check a concern. Anyone can get scabies; it is not caused by being dirty.</p>',
        '<p>Use your own towel and comb and follow a suitable care routine. Washing is helpful daily care, but it does not prevent or treat every skin condition. Tell a trusted carer about a new, painful or itchy patch. Do not share medicines or try unknown substances.</p>',
      ] },
      { heading: 'Infections that can spread through the air', paragraphs: [
        '<p>Some infections can spread through tiny particles released into the air when a person breathes, talks, sings, coughs or sneezes. Some of these particles are tiny droplets. Another person may breathe in infectious particles. Examples include tuberculosis (TB), influenza (flu), measles and chickenpox.</p>',
        '<p>Different infections can spread in more than one way. We cannot diagnose someone by seeing a cough. A carer and health professional help decide the right care.</p>',
      ] },
      { heading: 'Reducing risk and seeking help', paragraphs: [
        '<p>Use a tissue or elbow to cover a cough or sneeze and wash hands at important times. Suitable ventilation and other measures can reduce the chance of infection. Adults decide when it is safe to open windows and follow appropriate local health advice.</p>',
        '<p>Vaccines protect against particular diseases; there is not one vaccine for every infection. Carers arrange recommended vaccinations and advice about illness and school attendance. No single habit promises complete protection. Tell a trusted carer when you feel unwell and treat others kindly.</p>',
      ] },
    ];
    lesson.summary_points = ['I will use my own towel and comb and ask a carer about a skin concern.',
      'I know that some infections can spread through particles in the air, including during breathing or talking.',
      'I will cover coughs, wash hands and follow suitable health advice with my carer.',
      'I will not blame or diagnose a classmate who is unwell.'];
    lesson.exercises[2].prompt = 'Sharing towels can spread some skin infections.';
    lesson.exercises[2].answer = 'True';
    lesson.exercises[2].explanation = 'Some infections can pass through shared items, so using your own towel can reduce risk.';
    lesson.exercises[3].prompt = 'Which personal item used to dry your body should you avoid sharing?';
    lesson.exercises[3].answer = 'towel';
    lesson.exercises[3].explanation = 'Use your own towel and comb. Washing alone does not prevent every skin condition.';
    const habit = draft.generated.practice.questions.find((q) => /Which habit prevents skin diseases/i.test(q.prompt));
    if (habit) {
      habit.prompt = 'Which is a helpful daily care habit?';
      habit.explanation = 'Suitable washing is part of daily care, but it does not prevent or treat every skin condition.';
    }
    const theory = draft.generated.practice.questions.find((q) => /Name two air-borne diseases/i.test(q.prompt));
    if (theory) {
      theory.prompt = 'Name two infections that can spread through the air and two measures that can reduce risk.';
      theory.answer = 'For example: tuberculosis and influenza (flu). Suitable ventilation and covering coughs can reduce risk. Follow appropriate health advice; vaccines protect against particular diseases, not every infection.';
      theory.explanation = 'Name two appropriate examples and two suitable measures without claiming any measure gives complete protection.';
      theory.keywords = ['tuberculosis', 'flu', 'ventilat', 'cough', 'vaccinat'];
    }
    const ringworm = draft.generated.arena.find((q) => q.prompt === 'Prevents ringworm?');
    if (ringworm) {
      ringworm.prompt = 'Which choice helps reduce the risk of spreading some skin infections?';
      ringworm.explanation = 'Using your own towel avoids sharing an item through which some infections can spread.';
    }
    questionReview = true;
    sources.push('https://www.nhs.uk/conditions/scabies/',
      'https://www.who.int/news/item/18-04-2024-leading-health-agencies-outline-updated-terminology-for-pathogens-that-transmit-through-the-air');
  }
  if (id === 'b3_science_5_3_2') {
    lesson.chunks[1].paragraphs = ['<p>Visible mould, slime, damaged or swollen cans, or an unusual smell noticed without close inspection can be warning signs. Do not taste, deliberately sniff closely or touch suspicious food to test it.</p>', '<p>Harmful contamination may have no visible warning. Food that looks or smells normal is not automatically safe. A trusted adult decides on safe storage and disposal.</p>'];
    lesson.chunks[2].paragraphs = ['<p>Adults keep suitable foods at safe temperatures and protect them from pests and contamination. Dry foods need appropriate clean, dry storage. Covering food helps keep flies off, but it does not make warm stored food safe forever.</p>', '<p>Reheating does not reliably make spoiled or badly stored food safe. Do not open swollen cans or trim mould as a child’s experiment. Tell a carer and leave suspicious food alone.</p>'];
    lesson.summary_points = ['I can name causes of spoilage without handling suspicious food.',
      'I will never taste or closely sniff food to test whether it is safe.',
      'I know that harmful contamination may be invisible.',
      'I will ask a carer about safe storage or disposal rather than rely on reheating.'];
    lesson.key_terms = lesson.key_terms.map((term) => term.term === 'food poisoning'
      ? { ...term, meaning: 'illness caused by harmful contamination in food' } : term);
    lesson.exercises[0].prompt = 'What type of living thing is mould?';
    lesson.exercises[0].options = ['a fungus', 'a metal', 'a grain of salt', 'a plastic'];
    lesson.exercises[0].answer = 'a fungus';
    lesson.exercises[0].explanation = 'Mould is a fungus that can grow on food.';
    lesson.exercises[3].prompt = 'What fuzzy growth on old bread can be a visible warning of spoilage?';
    lesson.exercises[3].answer = 'mould';
    lesson.exercises[3].explanation = 'Visible mould is a warning. Do not touch or taste it, and remember unsafe food may have no visible warning.';
    const fish = draft.generated.practice.questions.find((q) => /Which is a sign of spoiled fish/i.test(q.prompt));
    if (fish) {
      fish.prompt = 'Which description in a picture or account is a warning about fish?';
      fish.explanation = 'An account of unusual smell and slime is a warning; children should not sniff closely, touch or taste suspicious food. Normal appearance does not prove safety.';
    }
    questionReview = true;
    sources.push('https://www.fda.gov/consumers/consumer-updates/are-you-storing-food-safely',
      'https://www.canada.ca/en/health-canada/services/general-food-safety-tips/food-safety-tips-leftovers.html');
  }
  if (id === 'b3_owop_1_2_1') {
    lesson.chunks = [
      { heading: 'Suitable care routines', paragraphs: ['<p>Personal hygiene includes caring for your body and clothes, including changing underwear regularly with suitable support. Follow a bathing and toothbrushing routine with your carer. Wash hands with soap and clean running water before eating and after using the toilet. A Veronica bucket can provide running water where suitable.</p>', '<p>Use a tissue or elbow for a cough or sneeze. Germs is an everyday word for tiny things that can cause infections, including some bacteria and viruses. Not every tiny living thing is harmful. Some infections, including cholera, can spread through contaminated food or water. Hygiene can reduce some risks; it does not prevent every illness, and illness is not proof of poor care.</p>'] },
      { heading: 'Safety and trusted help', paragraphs: ['<p>Check with your trusted carer before going anywhere or accepting a request, even from someone you know. Tell a trusted adult about unsafe touch, threats or any situation that worries you. If safe and possible, say no, move away and tell: NO, GO, TELL. If you could not do these things, the harm is still not your fault.</p>', '<p>Cross roads with a trusted adult at a suitable place and check traffic. Keep away from fire, wires, unknown chemicals and medicines, deep water and open drains. Children are never responsible for someone else harming them.</p>'] },
      { heading: 'Emergency help', paragraphs: ['<p>Adults can teach a child how to get help safely. Ghana’s Ministry of the Interior lists <strong>112</strong> for general emergencies, <strong>191</strong> for police and <strong>192</strong> for the fire service. The National Ambulance Service directs medical emergency calls to <strong>112</strong>. Call for real emergencies, not practice calls. A carer should check current local guidance.</p>', '<p>Do not share a home address or contact number publicly for this lesson. Use a pretend role-play to practise explaining a problem to a trusted helper.</p>'] },
    ];
    lesson.summary_points = ['I will follow care routines with suitable support.',
      'I will check with my trusted carer before going anywhere, including with someone I know.',
      'I will tell a trusted adult when unsafe and keep seeking help if needed.',
      'I know that emergency numbers are for real emergencies, not practice calls.'];
    lesson.exercises[1].prompt = 'Using a tissue or elbow for a cough or sneeze can help reduce the spread of some infections.';
    lesson.exercises[1].explanation = 'Covering a cough or sneeze helps reduce risk, but no single measure stops all transmission.';
    lesson.exercises[3].prompt = 'The everyday name for tiny things that can cause some infections is:';
    lesson.key_terms = lesson.key_terms.map((term) => term.term === 'germs'
      ? { ...term, meaning: 'an everyday name for tiny things that can cause infections' } : term);
    for (const q of draft.generated.practice.questions) {
      if (q.prompt === 'Which practice promotes personal hygiene?' && q.answer === 'changing underwear daily') {
        q.options = q.options.map((option) => option === 'changing underwear daily' ? 'changing underwear regularly' : option);
        q.answer = 'changing underwear regularly';
      }
      if (q.prompt === 'Poor hygiene can cause:') {
        q.prompt = 'Which infection can spread through contaminated food or water?';
        q.explanation = 'Cholera can spread through contaminated food or water. Suitable hygiene and safe water help reduce risk.';
      }
      if (q.prompt === 'Before crossing, look left, right and left again.') {
        q.prompt = 'A child should cross with a trusted adult who checks traffic before crossing.';
        q.explanation = 'A crossing place and direction check do not replace adult supervision and checking all relevant traffic.';
      }
      if (q.prompt === 'Which number calls an ambulance in Ghana?') {
        q.prompt = 'Which number does Ghana’s National Ambulance Service direct medical emergency calls to?';
        q.options = q.options.map((option) => option === '193' ? '112' : option);
        q.answer = '112';
        q.explanation = 'The National Ambulance Service lists 112. Use it only for a real emergency, never a practice call.';
      }
      if (/Explain two ways of promoting personal hygiene/i.test(q.prompt)) {
        q.answer = 'For example: wash hands with soap at important times and follow toothbrushing routines with support; cross with a trusted adult who checks traffic and check with a trusted carer before going anywhere.';
        q.keywords = ['wash hands', 'brush', 'trusted', 'traffic', 'tell'];
      }
    }
    questionReview = true;
    sources.push('https://mint.gov.gh/agencies/ghana-national-fire-service/contact',
      'https://mint.gov.gh/public/index.php/agencies/ghana-police-service/contact', 'https://nas.gov.gh/contact.php');
  }
  if (id === 'b3_ghanaian_language_1_6_1') {
    lesson.chunks[0].paragraphs = ['<p>Greetings can use words, waves, a nod or other gestures. The taught direction words are <strong>nifa</strong> (right) and <strong>benkum</strong> (left). Learn the examples in their cultural context. A teacher may describe a customary handshake or respectful gesture, but not every person can or wants to use the same movement.</p>'];
    lesson.chunks[1].paragraphs = ['<p>The customary Akan handshake described in this lesson uses the right hand and an order the teacher models. Customs vary. Disability, injury or a preference not to touch is not rudeness. A respectful verbal greeting or comfortable gesture can be used instead.</p>'];
    lesson.exercises[0].prompt = 'Which hand is used in the customary Akan handshake described here?';
    lesson.exercises[0].explanation = 'The described custom uses the right hand. A comfortable respectful alternative is appropriate when needed.';
    lesson.exercises[2].prompt = 'The handshake order described in this lesson moves from right to left in the group.';
    lesson.exercises[2].explanation = 'This is the custom described here, not a rule about every person or every greeting.';
    const hand = draft.generated.practice.questions.find((q) => /Greeting with the left hand is polite/i.test(q.prompt));
    if (hand) {
      hand.prompt = 'The customary Akan handshake described here normally uses the left hand.';
      hand.explanation = 'The described custom uses the right hand. Do not label a person rude because of disability, injury or a comfortable alternative.';
    }
    const arena = draft.generated.arena.find((q) => q.prompt === 'Rude greeting?');
    if (arena) {
      arena.prompt = 'Which option differs from the customary right-hand handshake described here?';
      arena.explanation = 'It differs from that particular custom; a person who needs another greeting is not being judged rude.';
    }
    lesson.summary_points = ['I can describe a taught non-verbal greeting in its context.',
      'I will choose a respectful greeting that is comfortable for me.',
      'I will not force touch or judge disability or injury as rudeness.'];
    questionReview = true;
  }
  if (id === 'b3_ghanaian_language_1_8_1') {
    lesson.chunks = lesson.chunks.filter((chunk) => chunk.editorial_section !== 'b3_safety_context');
    lesson.chunks.push({ editorial_section: 'b3_safety_context', heading: 'A story and a safe real-life choice', paragraphs: ['<p>The passage describes what Kwasi does. In real life, check with a trusted adult before going with someone unfamiliar, carrying a heavy load or accepting a gift. Kindness can mean calling a trusted helper rather than taking a risk yourself.</p>'] });
  }
  if (id === 'b3_science_2_1_1') {
    lesson.chunks[1].paragraphs = ['<p>Rainfall patterns vary across Ghana. Wetter and drier periods recur broadly through the year, but their dates, lengths and rainfall differ by place and year. Some areas have more than one main rainy period. A season is not a promise about every day’s weather.</p>'];
  }
  if (id === 'b3_science_2_1_3') sources.push('https://weather.metoffice.gov.uk/learn-about/weather/types-of-weather/snow/sleet');
  if (id === 'b3_history_2_4_1') sources.push('https://whc.unesco.org/en/list/34');
  return { sources, questionReview };
}

module.exports = { fix };
