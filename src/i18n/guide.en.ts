import type { Topic } from './strings';

/** The guide in English. It follows the Russian one chapter for chapter and passage for passage. */
export const GUIDE_EN: Topic[] = [
  {
    id: 'overview',
    title: 'The anthill, outside and inside',
    body: [
      'Most of a real anthill is hidden underground. All that shows outside is the entrance and the heaps of soil, or, with wood ants, a dome of needles and twigs. The nests of some species go several metres deep and are made of many levels of chambers joined by tunnels.',
      'The life of a colony is split between two worlds. On the surface the ants look for food and meet enemies and bad weather. Underground the queen lives, the larvae grow and the stores are kept: it is dark, damp and safe there.',
      {
        tip: 'That is why the simulator has two layers, “Surface” and “Underground”. Switch between them with the buttons or the Tab key. The nest here is flat: all its chambers lie on one level.',
      },
      {
        tip: 'On the surface the red cells are food, and the pale patch by the entrance is the mound of soil carried out; ants do not walk on water or rocks. Underground the pale passages are tunnels, the wide patches are chambers, the reddish cells in them are stores, and the highlight on the soil marks digging that is planned.',
      },
      {
        tip: 'Time runs fast: a game day lasts 4 minutes at speed 1×, and the life of a worker is squeezed into a week. Pick the speed from the list next to the pause button, or with the < and > keys.',
      },
      {
        tip: 'The icon with three bars, or the Esc key, opens the menu. There you can start a new simulation, save the current one or load a saved one, and pick the language in the settings.',
      },
    ],
  },
  {
    id: 'colony',
    title: 'The colony is a single organism',
    body: [
      'Ants are social insects. A single ant will not live long away from its colony. A colony is often called a superorganism, in which the individual ants play the part of cells. It may hold anything from a few dozen ants to millions, depending on the species.',
      'A colony has castes. The queen (sometimes several) lays the eggs. The workers — sterile females — do everything else: they feed, build, gather food and defend the nest. In many species workers come in different sizes: the small ones look after the larvae, while the large “soldiers” defend the nest and crack hard prey.',
      'The queen, for all her name, commands no one. Each worker follows simple rules and responds to what it senses nearby: smells, hungry larvae, crowding. The complex behaviour of the colony arises from these simple rules by itself — this is called self-organisation.',
      'A new colony is founded by a young queen. Winged males and future queens fly out of their nests on a mating flight. After it the males die, while the queen sheds her wings, digs into the ground and, most often alone, raises her first workers.',
      {
        tip: 'Nobody gives orders in the simulator either: each ant decides for itself what to do, going by how well fed it is, how old it is and what the nest is short of. The colony starts out with a queen and a hundred identical workers; there are no males and no mating flight.',
      },
      {
        tip: 'Open “Charts” (the C key). The number of workers grows while there is enough food and falls when there is too little: the queen lays eggs the more readily, the more stores there are for each worker.',
      },
    ],
  },
  {
    id: 'growth',
    title: 'From egg to ant',
    body: [
      'Ants develop through complete metamorphosis, like butterflies: egg → larva → pupa → adult ant. The whole journey usually takes one to two months.',
      'A larva looks like a small white legless grub. It cannot find food for itself — the workers feed it. It is the larvae that grow; an adult ant no longer does.',
      'A pupa neither eats nor moves: inside it the body is rebuilt into an adult ant. In many species the pupa lies in a cocoon — it is these cocoons that people commonly call “ant eggs”.',
      'The workers tend the eggs, larvae and pupae all the time: they clean them, feed them, sort them by age into separate piles and carry them to wherever it is warmer and damper.',
      {
        tip: 'Switch to the “Underground” layer and find the first chamber: it holds the queen, the eggs, the larvae and the pupae. Click any of them with the “Inspect” tool — the card will show how long it still has to grow.',
      },
      {
        tip: 'The timings in the simulator are compressed: an egg becomes a larva in 2 game hours, a larva has to be fed three times, and a pupa matures in 3 hours. When food is short, the larvae are the first to die — their count will appear in the colony panel.',
      },
    ],
  },
  {
    id: 'worker',
    title: 'The life of a worker ant',
    body: [
      'In many species the job depends on age. Young workers stay deep in the nest and look after the queen and the larvae. Those a little older build and clean the nest. The oldest go out for food — such workers are called foragers. It is the most dangerous job, and the colony risks those who have the least time left to live anyway.',
      'The division is flexible: if there are too few nurses or foragers, ants change jobs.',
      'Adult ants feed mostly on liquid food and share it with one another mouth to mouth. A forager brings food home in its crop — the “social stomach” — and hands it out to the others.',
      'Workers live from a few months to a few years. Queens live far longer: the record for the black garden ant is almost 29 years. The workers carry dead ants out of the nest to a special place — this is how the colony protects itself from disease.',
      'Ants sleep in snatches. Fire ant workers doze about 250 times a day, for roughly a minute each time.',
      {
        tip: 'Pick the “Inspect” tool (the I key) and click an ant. The card shows its age, its reserves, what it is doing and why; the camera will follow it.',
      },
      {
        tip: 'Here a new worker stays inside for its first game day and a half: it feeds the queen and the larvae, digs or rests. Then it becomes a forager, and it lives only 5.5–8 game days in all.',
      },
      {
        tip: 'Ants in the simulator do not share food: when one gets hungry, it goes to the stores itself. If they are empty, hungry ants go out for food even at night and in the rain.',
      },
    ],
  },
  {
    id: 'foraging',
    title: 'How ants find food',
    body: [
      'Scouts leave the nest and wander around the neighbourhood. Having found food, an ant returns home and marks the way with a scented substance — a pheromone — touching the ground with the tip of its abdomen.',
      'Other ants pick up the trail with their antennae and follow it to the food. Coming back with their load, they mark the way too. The trail grows stronger and more and more ants follow it — this is positive feedback.',
      'The pheromone evaporates. When the food runs out, the trail is no longer renewed and it fades. That is how the colony “forgets” places that have been emptied.',
      'Ants manage more trips along a short path than along a long one, so it smells stronger and in time most of them choose it. This was shown by a famous 1989 experiment with Argentine ants and two bridges of different length. This behaviour is the model for “ant colony algorithms”, which computers use to find short routes.',
      'Ants eat many things: insects, seeds, the sweet secretions of aphids. For the sake of those secretions some species guard aphids from predators.',
      {
        tip: 'The “Trails” buttons (the T and H keys) show two scents: the yellow one leads to food, the lilac one leads home. The brighter a trail, the stronger it is. In the simulator the “home” scent stands in for the sun and the step counting by which real ants find their way.',
      },
      {
        tip: 'Take the “Food” tool (the E key) and drop a pile away from the trails. At first a scout will come across it by chance, and within a few minutes a path will stretch out to it.',
      },
      {
        tip: 'Wait until the pile runs out: the trail will no longer be renewed, and it will fade within a couple of game hours. And if you put a “Rock” (the R key) across a busy trail, the ants will have to find a way round, and the trail will take a new course.',
      },
    ],
  },
  {
    id: 'movement',
    title: 'How an ant chooses its way',
    body: [
      'Ants compare the scent at the left and the right antenna and turn to where it is stronger. In experiments, ants with their antennae crossed lost the trail.',
      'Random deviations are useful: ants that have lost the trail sometimes find new food or a shorter way.',
      'Scent is not the only guide. Desert ants of the genus Cataglyphis return home in a straight line even if they searched for food in zigzags: they count their steps and keep their bearing by the sun. This is called path integration. Many species also remember landmarks.',
      'In the nest, in complete darkness, ants rely on touch, the smells of the nest itself and memory.',
      {
        tip: 'Click an ant on the surface with “Inspect”. The three dots in front of it are its “antennae”: they measure the scent to the left, straight ahead and to the right. The ant turns to where the scent is stronger, and always a little at random.',
      },
      {
        tip: 'With no trail, only the random turn is left — that is what a scout’s wandering looks like. Food in sight matters more than any trail, and an ant goes round water and rocks on the nearest free side.',
      },
      {
        tip: 'Underground, a selected ant shows its route: there it walks to its goal by the shortest way. This simplification stands in for the touch and memory of real ants.',
      },
    ],
  },
  {
    id: 'nest',
    title: 'How the nest is built',
    body: [
      'Ants dig with their jaws, carry the soil out grain by grain and tip it out by the entrance — hence the craters and little heaps around their holes.',
      'A nest has chambers for different purposes: for the queen, for the eggs and larvae, for the stores. The larvae and pupae are carried from chamber to chamber, following the warmth and the damp.',
      'The builders have no blueprint. The shape of the nest comes out of simple rules: dig where the neighbours are digging, and widen where it is cramped.',
      'The nest also keeps the climate. The dome of wood ants warms up in the sun, while deep down the temperature and the humidity hardly change.',
      {
        tip: 'Switch to the “Underground” layer. The highlighted soil is what the colony has marked to be dug out: the more ants and stores there are, the more room is needed. A new tunnel usually ends in a chamber.',
      },
      {
        tip: 'Follow a digger: it digs out a cell, carries the crumb outside and drops it at the edge of the mound, which is why the heap by the entrance grows along with the nest. No more than 15% of the colony digs at once.',
      },
      {
        tip: 'Unlike in nature, the places to dig are marked out here by “the colony as a whole”, and the ants only carry out what has been marked.',
      },
    ],
  },
  {
    id: 'weather',
    title: 'Day, night and rain',
    body: [
      'In many species activity depends on the time of day and the temperature. Some work by day, others at dusk or at night, and in hot weather they sit out midday in the nest.',
      'Rain washes scent trails away. Ants wait it out in the nest, and some species close the entrances. In a flood, fire ants link together into a living raft and float off as a whole colony.',
      'In a temperate climate the colony overwinters: the ants retreat to deep chambers and barely move until spring.',
      {
        tip: 'The “Rain” button turns the rain on and off at any moment and is lit while it rains. Turn it on over a busy trail: the trails will be washed away, and the roads to food will have to be laid all over again.',
      },
      {
        tip: 'At nightfall and in the rain the ants leave the surface for the nest, while the work inside — feeding and digging — goes on. After rain, new food appears on the surface. There are no seasons and no overwintering in the simulator.',
      },
    ],
  },
  {
    id: 'enemies',
    title: 'Enemies and defence',
    body: [
      'Ants are hunted by spiders, predatory insects, birds and lizards. Some spiders — those of the genus Zodarion, for example — feed on almost nothing but ants.',
      'A single ant is weak, but the colony defends itself together. Ants bite, sting or spray acid, and an alarm pheromone calls the neighbours to help.',
      'The most common enemies of ants are other ants. Colonies fight over territory and food, and some species raid the nests of others.',
      {
        tip: 'The “Spider” tool (the P key) lets a predator loose where you click — by day and in dry weather. Foragers — the workers that gather food outside — rush at it if they are carrying nothing; the bar above the spider shows how much strength it has left.',
      },
      {
        tip: 'Compare a spider by a busy trail with one far away from it: the more ants there are nearby, the faster it weakens. A defeated spider becomes food, and an undefeated one leaves by itself once it has eaten its fill.',
      },
      {
        tip: 'There is no alarm pheromone in the simulator: only the ants that happen to be nearby attack the spider. There are no other colonies here either.',
      },
    ],
  },
];
