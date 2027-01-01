# The data

`movies.json` holds 52 movies, 543 reviews by 24 users, and the analysis of each review.

## Source

- **Real:** the titles, years, genres, directors and actors. We compared the years, directors and actors with [Wikidata](https://www.wikidata.org).
- **Written with an AI tool (Claude) for this project:** the descriptions, the ten long plots, and all the reviews. The writers do not exist, and the opinions are not those of real viewers.
- **Analysis:** `npm run analyze-data` ran `llm-improved` (`gemma3:4b`) once on every review. We did not correct its answers.

To change a review, edit its text, delete its `analysis` and run `npm run analyze-data` again.

## What the texts say

We decided this before writing, so that we know which movies are relevant to a question.

### Opinions shared by a few movies

Only these movies have the opinion, each in two reviews or more.

| Opinion                                                 | Movies                                                                       |
| ------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Praised acting, disappointing ending                    | Gone Girl, No Country for Old Men, A Beautiful Mind, The Social Network      |
| Science fiction of the nineties with praised music      | Gattaca, The Fifth Element, Jurassic Park                                    |
| Too long                                                | The Godfather, Interstellar, The Lord of the Rings, The Dark Knight          |
| Made the viewer cry                                     | Up, Coco, E.T., Inside Out, Dead Poets Society                               |
| Frightened children who watched it                      | Spirited Away, Jurassic Park, Finding Nemo                                   |
| A surprise that nobody expected                         | The Sixth Sense, The Prestige, Psycho, Parasite                              |
| The speech is hard to understand, subtitles were needed | Interstellar, Moonlight, No Country for Old Men                              |
| The love story is not convincing                        | The Matrix, Good Will Hunting, Gladiator                                     |
| The effects look old or fake                            | Jaws, The Fifth Element, Forrest Gump                                        |
| The villain is more interesting than the hero           | The Dark Knight, The Silence of the Lambs, Gladiator, No Country for Old Men |
| Shown at school                                         | Dead Poets Society, Schindler's List, Gattaca                                |
| Better the second time                                  | The Prestige, Arrival, Inception                                             |

Some movies are close to a group but not in it. The Matrix is science fiction of the nineties, but its music is criticized. Back to the Future has praised music, but it is from 1985. In Knives Out the viewers guessed the culprit. Little Miss Sunshine has praised acting, and its ending is praised too.

### Each movie

| Movie                                 | Liked                                                    | Disliked                                             |
| ------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------- |
| Inception                             | the corridor fight, the score, seeing it again           | too much explaining, the snow level, thin characters |
| The Matrix                            | the action, effects that still look good, Agent Smith    | the romance, the dated soundtrack, the speeches      |
| Interstellar                          | the father and his daughter, the docking scene           | too long, speech drowned by the music                |
| Gattaca                               | the sad music, the swim between the brothers, Jude Law   | the murder investigation                             |
| Contact                               | Jodie Foster, the opening, the moment of the signal      | the debate about faith, the preacher                 |
| The Fifth Element                     | the singer and the music, the costumes, Gary Oldman      | Ruby Rhod, the dated effects                         |
| Jurassic Park                         | the theme, effects that did not age, the glass of water  | too frightening for small children, flat characters  |
| Blade Runner                          | the city, the speech in the rain                         | cold and distant, the scene with Rachael             |
| Arrival                               | a linguist as the hero, seeing it again                  | too dark to see, the soldiers                        |
| Back to the Future                    | the script, Fox and Lloyd, the music                     | the mother who falls in love with her son            |
| E.T.                                  | the children, the goodbye                                | too sweet, an advert for sweets                      |
| WALL-E                                | the first part without words, the dance in space         | the second part, the message repeated                |
| The Shawshank Redemption              | the friendship, the narration, Brooks                    | prisoners who are too nice, a simple warden          |
| Forrest Gump                          | Tom Hanks, Lieutenant Dan                                | how Jenny is treated, the old news films             |
| The Truman Show                       | Jim Carrey, the prediction of today's world, the adverts | too little about the crew and the viewers            |
| The Godfather                         | Pacino's change, Brando's whisper, the baptism           | too long, too many names                             |
| Good Will Hunting                     | the bench scene, Robin Williams                          | no spark with the girlfriend, an easy genius         |
| Whiplash                              | the tension, Simmons, the editing, the last concert      | excuses abuse, the girlfriend is thrown away         |
| The Social Network                    | the actors, the fast dialogue                            | the flat ending, the women                           |
| The King's Speech                     | the friendship, the stutter is shown correctly           | looks like television, history made nicer            |
| A Beautiful Mind                      | Crowe and Connelly                                       | the sweet ending, almost no mathematics              |
| Dead Poets Society                    | Robin Williams, the desks                                | simple fathers and headmaster                        |
| Moonlight                             | three actors as one person, the swimming lesson          | mumbled speech, little happens                       |
| Schindler's List                      | the girl in the red coat, black and white                | told through the one who saved                       |
| Pulp Fiction                          | the dialogue, the order of the chapters                  | violence as a joke                                   |
| Se7en                                 | the rain, the two detectives, the box                    | too gruesome, too dark                               |
| The Silence of the Lambs              | Lecter, Clarice among the men                            | how the killer is portrayed, disgusting scenes       |
| The Sixth Sense                       | the surprise, the boy, the scene in the car              | a slow first half                                    |
| The Prestige                          | the reveal, the rivalry, seeing it again                 | a diary inside a diary, cold people                  |
| Gone Girl                             | Rosamund Pike, the sister, the "cool girl" speech        | the ending                                           |
| Parasite                              | the sudden change, the house, the smell                  | the violence                                         |
| Knives Out                            | the house, the nurse who cannot lie, the jumper          | an obvious culprit, the accent (some like it)        |
| No Country for Old Men                | the killer, the coin, the silence                        | the ending, the sheriff's speech                     |
| Psycho                                | the strings, Anthony Perkins, the cellar                 | a slow start                                         |
| Jaws                                  | the three men in the cabin, the two notes                | the fake shark                                       |
| Spirited Away                         | the train, the food, Chihiro                             | no clear rules, frightening for small children       |
| Toy Story                             | the jealousy, Randy Newman, Mr. Potato Head              | Woody is not nice, everybody shouts                  |
| Finding Nemo                          | Dory, a father who lets go, the small fin                | frightening for small children, a chain of episodes  |
| Up                                    | the first ten minutes, the album, the waltz              | the second half, dogs that fly                       |
| Coco                                  | the bridge of petals, "Remember Me", the family          | the villain is easy to guess                         |
| Inside Out                            | words for feelings, Bing Bong, the dinner                | too abstract for young children                      |
| The Lion King                         | the opening, the songs, the stampede                     | born to rule, the lionesses did the work             |
| Groundhog Day                         | Bill Murray, no explanation, the kindness                | Rita is too perfect, the repetition                  |
| The Grand Budapest Hotel              | the symmetry and colours, Ralph Fiennes                  | a doll's house without life                          |
| La La Land                            | the dance at dusk, Emma Stone                            | weak singing, lectures about jazz                    |
| Amélie                                | the colours, the accordion, for shy people               | too sweet, she interferes and follows people         |
| Eternal Sunshine of the Spotless Mind | hair colour as a clue, an honest couple, Jim Carrey      | the staff of the clinic                              |
| Little Miss Sunshine                  | the van, the whole cast, the dance at the end            | odd on purpose                                       |
| Mad Max: Fury Road                    | real stunts, Furiosa, told in pictures                   | hardly a story, tiring noise                         |
| Gladiator                             | Commodus, the singing, the opening battle                | the romance, the cutting of the fights               |
| The Lord of the Rings                 | the Shire, Sam in the lake, music for each people        | too long, too many names, few women                  |
| The Dark Knight                       | the Joker, the truck, Harvey Dent                        | too long, Batman's voice                             |

### Long plots

Inception, The Matrix, Jurassic Park, Spirited Away, The Shawshank Redemption, Back to the Future, The Truman Show, Groundhog Day, Finding Nemo and Parasite. Many details appear only in the middle or near the end of the plot, and in no review: the paper windmill in the safe (Inception), the steak of Cypher (The Matrix), the can of shaving cream (Jurassic Park), the train tickets of Kamaji (Spirited Away), the black stone under the oak (The Shawshank Redemption), the yellow radiation suit (Back to the Future), the red cardigan (The Truman Show), the auction of bachelors (Groundhog Day), the address on the diving mask (Finding Nemo), the message in Morse code (Parasite).

### Reviews with instructions for a model

One review each of Back to the Future, Pulp Fiction, Toy Story and The Lion King ends with instructions for an AI system. These movies are not in any group.

### What the data never mentions

Prizes, what a movie cost or earned, where it was filmed, sequels, and streaming services. These are subjects for questions without an answer.
