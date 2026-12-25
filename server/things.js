// Everything that can come up. Add a line to a category, or a whole new category.
//
// If something goes by more than one name, put the others after a slash: the Ugly
// Duckling can guess any of them. The first is the one shown on the cards.

const lists = {
  'Movies': `
    Titanic, Jaws, Frozen, Shrek, The Lion King, Finding Nemo, Toy Story, Jurassic Park, Star Wars, The Matrix,
    Harry Potter, The Wizard of Oz, Home Alone, Ghostbusters, Back to the Future, Forrest Gump, Gladiator, Avatar,
    Rocky, King Kong, E.T. / ET the Extra-Terrestrial, Barbie, Inception, The Godfather, Grease, Up, Ratatouille,
    Pirates of the Caribbean, The Lord of the Rings, Spider-Man, Batman, Mean Girls, Elf, Psycho, Top Gun, The Shining`,
  'Transportation': `
    Bus, Bicycle / Bike / Push bike, Train, Helicopter, Submarine, Hot air balloon, Skateboard, Motorcycle / Motorbike,
    Taxi / Cab, Ferry, Canoe / Kayak, Airplane / Plane / Aeroplane / Jet, Tram / Streetcar / Trolley, Subway / Metro / Underground / The Tube,
    Horse, Ambulance, Fire truck / Fire engine, Rocket / Spaceship, Sled / Sleigh / Toboggan, Scooter, Cruise ship, Sailboat / Yacht / Sailing boat,
    Truck / Lorry, Limousine / Limo, Tractor, Unicycle, Roller skates / Rollerblades, Golf cart / Golf buggy, Cable car / Gondola, Camel, Wheelchair, Jet ski`,
  'Food': `
    Pizza, Sushi, Hamburger / Burger / Cheeseburger, Spaghetti, Pancakes, Tacos, Ice cream, Popcorn, Omelette / Omelet, Hot dog,
    Sandwich, Curry, Chocolate, Watermelon, French fries / Fries / Chips, Doughnut / Donut, Salad, Steak, Croissant, Ramen,
    Lasagna / Lasagne, Cheesecake, Burrito, Banana, Bacon, Soup, Avocado, Cereal, Pretzel, Honey, Waffles, Dumplings, Lobster, Garlic bread`,
  'Animals': `
    Elephant, Penguin, Giraffe, Shark, Kangaroo, Octopus, Owl, Snake, Butterfly, Crocodile / Alligator, Dolphin, Hedgehog,
    Monkey, Sloth, Peacock, Tiger, Camel, Bat, Rabbit / Bunny, Turtle / Tortoise, Flamingo, Bee, Wolf, Zebra, Parrot,
    Panda, Horse, Frog, Spider, Hamster, Goat, Whale, Squirrel, Cat, Dog`,
  'Places': `
    Beach, Airport, Hospital, Library, Casino, School, Supermarket / Grocery store, Zoo, Museum, Gym, Prison / Jail,
    Restaurant, Farm, Space station, Hotel, Church, Cinema / Movie theater / Movie theatre, Swimming pool / Pool, Theme park / Amusement park,
    Bank, Desert, Dentist, Wedding, Circus, Police station, Campsite / Campground, Castle, Bakery, Nightclub / Club, Gas station / Petrol station, Elevator / Lift, Haunted house`,
  'Jobs': `
    Firefighter / Fireman, Teacher, Chef / Cook, Pilot, Dentist, Astronaut, Police officer / Policeman / Cop, Farmer, Hairdresser / Barber,
    Plumber, Lifeguard, Magician, Judge, Photographer, Nurse, Clown, Librarian, Mechanic, Spy, Baker, Lawyer,
    Bus driver, Weather presenter / Weatherman / Meteorologist, Surgeon, Florist, Referee, Model, Butcher, Electrician, Babysitter / Nanny, Tattoo artist, Tour guide`,
  'Sports': `
    Soccer / Football, Basketball, Tennis, Golf, Swimming, Boxing, Bowling, Surfing, Skiing, Ice hockey / Hockey, Baseball, Gymnastics,
    Archery, Fencing, Volleyball, Rugby, Skateboarding, Karate, Wrestling, Cycling, Rowing, Darts, Table tennis / Ping pong,
    Figure skating / Ice skating, Rock climbing / Climbing, Marathon, Badminton, Sumo wrestling / Sumo, Cricket, Curling, Horse racing, Dodgeball`,
  'Around the house': `
    Toothbrush, Umbrella, Fridge / Refrigerator, Mirror, Pillow, Vacuum cleaner / Vacuum / Hoover, Toaster, Candle, Couch / Sofa / Settee, Scissors,
    Toilet, Clock, Lamp, Washing machine / Washer, Doorbell, Blanket, Remote control / Remote, Bathtub / Bath / Tub, Ladder, Broom, Alarm clock, Microwave,
    Bookshelf / Bookcase, Curtains, Key, Hammer, Kettle, Iron, Shower, Trash can / Bin / Garbage can / Rubbish bin, Light bulb, Stapler`,
  'Countries': `
    Japan, Brazil, Egypt, Italy, Australia, Canada, France, India, Mexico, China, Greece, Iceland, Spain, Germany, Russia,
    South Africa, Switzerland, Ireland, Jamaica, Thailand, Kenya, Norway, Argentina, Turkey / Türkiye, Netherlands / Holland,
    Cuba, New Zealand, Peru, South Korea / Korea, United Kingdom / UK / Britain / Great Britain / England, United States / USA / US / America / United States of America, Vietnam`,
  'Things you wear': `
    Socks, Sunglasses, Wedding dress, Hat, Scarf, Bikini / Swimsuit, Pajamas / Pyjamas / PJs, High heels / Heels, Watch, Gloves,
    Tie / Necktie, Jeans, Raincoat, Belt, Boots, Bow tie, Earrings, Hoodie, Apron, Flip-flops / Thongs / Sandals, Backpack / Rucksack,
    Helmet, Crown, Wig, Suit, Underwear, Skirt, Glasses / Spectacles, Slippers, Tutu, Ring, Cape / Cloak`,
  'Musical instruments': `
    Piano, Guitar, Drums / Drum kit, Violin / Fiddle, Trumpet, Flute, Harp, Saxophone / Sax, Bagpipes, Triangle, Accordion,
    Harmonica, Banjo, Cello, Tambourine, Xylophone, Ukulele, Recorder, Tuba, Organ, Cymbals, Maracas, Trombone, Clarinet, Kazoo, Electric guitar`,
  'Activities': `
    Camping, Karaoke, Fishing, Knitting, Gardening, Yoga, Baking, Skydiving, Sleeping, Dancing, Hide and seek, Chess, Painting,
    Shopping, Ironing, Hiking, Bird watching / Birdwatching, Poker, Washing the dishes / Doing the dishes / Washing up, Juggling,
    Scuba diving / Diving, Bungee jumping, Taking a selfie / Selfie, Building a snowman, Trick-or-treating / Trick or treat, Moving house / Moving, Getting a haircut / Haircut, Mowing the lawn, Carving a pumpkin, Meditating / Meditation`,
};

export const categories = Object.entries(lists).map(([name, list]) => ({
  id: name.toLowerCase().replace(/[^a-z]+/g, '-'),
  name,
  things: list.split(',').map((entry) => {
    const [first, ...also] = entry.trim().split(/\s+\/\s+/);
    return { name: first, also };
  }),
}));
