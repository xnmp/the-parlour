import type { Rng } from '@parlour/shared';

/**
 * ~300 drawable common nouns — no difficulty labels, per the real site.
 * Mixed lengths, including a few multi-word entries (e.g. POST OFFICE,
 * ICE CREAM); the hint mask shows their internal space as a gap, not a
 * blank. See docs/games/drawasaurus.md "Flow".
 */
export const WORDS: readonly string[] = [
  // Animals
  'DOG', 'CAT', 'FISH', 'BIRD', 'HORSE', 'COW', 'PIG', 'SHEEP', 'GOAT', 'DUCK',
  'CHICKEN', 'RABBIT', 'MOUSE', 'RAT', 'FROG', 'TURTLE', 'SNAKE', 'LIZARD',
  'SPIDER', 'ANT', 'BEE', 'BUTTERFLY', 'OWL', 'EAGLE', 'PENGUIN', 'DOLPHIN',
  'WHALE', 'SHARK', 'OCTOPUS', 'CRAB', 'WORM', 'BEAR', 'WOLF', 'FOX', 'DEER',
  'MOOSE', 'ELK', 'LION', 'TIGER', 'ZEBRA', 'GIRAFFE', 'ELEPHANT', 'MONKEY',
  'KANGAROO', 'PANDA', 'CAMEL', 'BAT', 'SQUIRREL', 'RACCOON', 'SEAL',
  'FLAMINGO', 'PEACOCK', 'PARROT', 'CROW', 'SEAGULL', 'HAWK', 'SWAN',
  'TURKEY', 'JELLYFISH', 'STARFISH', 'MOTH', 'LADYBUG', 'GRASSHOPPER',
  'CATERPILLAR',

  // Food
  'PIZZA', 'BURGER', 'HOT DOG', 'SANDWICH', 'TACO', 'BURRITO', 'SUSHI',
  'NOODLES', 'SPAGHETTI', 'PANCAKE', 'DONUT', 'COOKIE', 'CAKE',
  'BIRTHDAY CAKE', 'PIE', 'BREAD', 'CHEESE', 'BUTTER', 'EGG', 'BACON',
  'STEAK', 'CHICKEN LEG', 'PRETZEL', 'CHIPS', 'FRENCH FRIES', 'ICE CREAM',
  'MILKSHAKE', 'COFFEE', 'TEA', 'JUICE', 'WATERMELON', 'BANANA', 'APPLE',
  'ORANGE', 'STRAWBERRY', 'PINEAPPLE', 'CHERRY', 'LEMON', 'CARROT',
  'POTATO', 'TOMATO', 'CORN', 'PUMPKIN', 'MUSHROOM', 'BROCCOLI',
  'PEANUT BUTTER', 'CANDY', 'LOLLIPOP', 'CHOCOLATE BAR', 'PRETZEL STICK',
  'PANCAKE STACK',

  // Household / objects
  'CHAIR', 'TABLE', 'SOFA', 'BED', 'LAMP', 'MIRROR', 'CLOCK', 'ALARM CLOCK',
  'WINDOW', 'DOOR', 'KEY', 'LADDER', 'VACUUM', 'WASHING MACHINE', 'FRIDGE',
  'OVEN', 'MICROWAVE', 'PILLOW', 'BLANKET', 'TOWEL', 'SOAP', 'TOOTHBRUSH',
  'SCISSORS', 'HAMMER', 'SCREWDRIVER', 'ROPE', 'CANDLE', 'FLASHLIGHT',
  'LIGHT BULB', 'BUCKET', 'BASKET', 'SHOPPING CART', 'BACKPACK', 'SUITCASE',
  'UMBRELLA', 'WALLET', 'GLASSES', 'RING', 'CROWN', 'FLAG', 'BALLOON',
  'KITE', 'KEY CHAIN', 'PICTURE FRAME', 'COAT HANGER', 'TRASH CAN',
  'GARBAGE TRUCK', 'PIGGY BANK',

  // Vehicles / places
  'CAR', 'TRUCK', 'BUS', 'TRAIN', 'TRAIN STATION', 'AIRPLANE', 'HELICOPTER',
  'BOAT', 'SHIP', 'ROCKET', 'BICYCLE', 'MOTORCYCLE', 'SKATEBOARD',
  'FIRE TRUCK', 'POLICE CAR', 'AMBULANCE', 'TRAFFIC LIGHT', 'STREET LIGHT',
  'FIRE HYDRANT', 'PARKING LOT', 'BRIDGE', 'CASTLE', 'TOWER', 'LIGHTHOUSE',
  'FARM', 'SCHOOL', 'HOSPITAL', 'LIBRARY', 'CHURCH', 'POST OFFICE',
  'SUPERMARKET', 'RESTAURANT', 'TENT', 'SKYSCRAPER', 'PYRAMID',
  'SWIMMING POOL', 'GAS STATION',

  // Nature
  'SUN', 'MOON', 'STAR', 'CLOUD', 'RAINBOW', 'RAIN', 'SNOW', 'SNOWMAN',
  'VOLCANO', 'MOUNTAIN', 'OCEAN', 'RIVER', 'LAKE', 'WATERFALL', 'FOREST',
  'DESERT', 'ISLAND', 'BEACH', 'TREE', 'FLOWER', 'SUNFLOWER', 'ROSE',
  'CACTUS', 'LEAF', 'TORNADO',

  // Clothing
  'HAT', 'SHIRT', 'T-SHIRT', 'DRESS', 'SKIRT', 'PANTS', 'SHORTS', 'SOCK',
  'SHOE', 'BOOT', 'JACKET', 'COAT', 'SWEATER', 'SUNGLASSES', 'SWIMSUIT',

  // Sports / instruments / tools
  'FOOTBALL', 'SOCCER BALL', 'BASKETBALL', 'BASEBALL', 'BASEBALL BAT',
  'TENNIS RACKET', 'GOLF CLUB', 'BOWLING BALL', 'HOCKEY STICK', 'SURFBOARD',
  'GUITAR', 'PIANO', 'DRUM', 'TRUMPET', 'SAXOPHONE', 'MICROPHONE',
  'HEADPHONES', 'CAMERA', 'TELEPHONE', 'COMPUTER', 'KEYBOARD', 'TELEVISION',
  'REMOTE CONTROL', 'BATTERY', 'TELESCOPE', 'MAP', 'GLOBE', 'BOOK',
  'PENCIL', 'CRAYON', 'PAINTBRUSH', 'FISHING ROD',

  // Fantasy / misc / body
  'DRAGON', 'UNICORN', 'MERMAID', 'GHOST', 'WITCH', 'WIZARD', 'VAMPIRE',
  'ZOMBIE', 'ROBOT', 'ALIEN', 'MONSTER', 'SKELETON', 'PIRATE', 'KNIGHT',
  'NINJA', 'SUPERHERO', 'ANGEL', 'EYE', 'HAND', 'FOOT', 'HEART', 'BRAIN',
  'TOOTH', 'NOSE', 'SKULL', 'SPACESHIP', 'ASTRONAUT',
] as const;

/** Number of words offered to the drawer for each choose-word turn. */
export const WORD_CHOICE_COUNT = 3;

/**
 * Offers `count` distinct words, sampled from `WORDS` without replacement.
 */
export function pickWordChoices(rng: Rng, count: number = WORD_CHOICE_COUNT): readonly string[] {
  let pool = WORDS;
  const choices: string[] = [];
  for (let i = 0; i < count; i++) {
    const word = rng.pick(pool);
    choices.push(word);
    pool = pool.filter((w) => w !== word);
  }
  return choices;
}
