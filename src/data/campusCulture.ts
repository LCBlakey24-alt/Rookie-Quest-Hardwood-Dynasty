// Permanent school IDs tie each campus tradition to the local landmark or mascot on its crest.
export const campusCulture: Record<string, [arena: string, tradition: string]> = {
  // Atlantic Coast
  'col-1-1': ['Casco Point Fieldhouse', 'Students sweep a beam of white scarves around the balcony like a lighthouse before tipoff.'],
  'col-1-2': ['Blackstone Loom Hall', 'The four corners take turns spinning rose pinwheels whenever the Millwrights go on a run.'],
  'col-1-3': ['Charter Oak Pavilion', 'Freshmen chalk a compass rose on the riverwalk, pointing one needle toward the visiting campus.'],
  'col-1-4': ['Hudson Eyrie', 'The top row folds its purple wings in a steep dive after every steal.'],
  'col-1-5': ['Passaic Dockhouse', 'Students haul a thick mooring line hand over hand along the rail during introductions.'],
  'col-1-6': ['Christina Landing', 'Seniors pass a bright orange pennant down the bleachers to mark each fast break basket.'],

  // Mid-Atlantic
  'col-2-1': ['Allegheny Crossing', 'Two banks of students link arms overhead to form a bridge for the starting five.'],
  'col-2-2': ['Capitol Steps Fieldhouse', 'A low whistle starts behind the home bench and swells into a roar at the opening tip.'],
  'col-2-3': ['Patapsco Loft', 'Each graduating class stitches its biggest road win into the great sail above the band.'],
  'col-2-4': ['James River Works', 'Engineering students tip a giant cardboard ladle and pour orange silk over the railing after dunks.'],
  'col-2-5': ['Hampton Roads Mill', 'Fans whirl blue towels faster with each pass against the home press.'],
  'col-2-6': ['Mill Mountain Bowl', 'Five residence halls each carry one point of a giant star to center court on opening night.'],

  // Carolina Piedmont
  'col-3-1': ['Quarry Street Gym', 'A senior in a hard hat knocks twice on a granite block before each home game.'],
  'col-3-2': ['Denim Row Arena', 'Students snap strips of old denim overhead in a crack of thunder after each block.'],
  'col-3-3': ['Pilot Ridge Hall', 'Freshmen bring pine sprigs from the foothills and weave a wreath for senior night.'],
  'col-3-4': ['Mint Street Stables', 'The student section crowns the loudest first-year fan and gives them the reins for halftime.'],
  'col-3-5': ['Falls Park Fieldhouse', 'Silk ribbons cascade down the student steps like the falls when the home side takes the lead.'],
  'col-3-6': ['Congaree Crescent', 'Students fan out paper palm fronds beneath a silver crescent for the last home game each winter.'],

  // Southern Tide
  'col-4-1': ['Cooper Sound Hall', 'Fans on opposite baselines trade sharp bird calls until the Harriers take the floor.'],
  'col-4-2': ['Canopy Square', 'Students walk from the oldest oak on campus carrying gold hoops wrapped in Spanish moss.'],
  'col-4-3': ['St. Johns Outpost', 'The river club sends a canvas hat along the front row to collect predictions before tipoff.'],
  'col-4-4': ['Lake Eola Court', 'The entire lower bowl freezes like stone until the first home basket breaks the spell.'],
  'col-4-5': ['Channel Pier Arena', 'A student captain blows a low ship horn from the balcony when the home team reaches eighty.'],
  'col-4-6': ['Hammock Tower Gym', 'After conference wins, freshmen lead a lantern walk under the oaks to ring the campus bell.'],

  // Gulf States
  'col-5-1': ['Delta Slipway', 'Students line the tunnel in two ranks and salute each starter with a folded paper sailor cap.'],
  'col-5-2': ['Red Mountain Shed', 'Students flick orange pennants above the tunnel like sparks escaping a furnace on rivalry night.'],
  'col-5-3': ['Capitol Grove', 'Students add a leaf bearing the final score to a painted oak after each home win.'],
  'col-5-4': ['Sandbar Pavilion', 'The kite club flies a blue hawk over the pier on the morning of each conference game.'],
  'col-5-5': ['Lantern Court', 'The student brass band leads a victory parade around the concourse under gold lily umbrellas.'],
  'col-5-6': ['Cypress Trace Hall', 'Students race homemade pirogues for the right to hang their banner above the tunnel on rivalry night.'],

  // Appalachian
  'col-6-1': ['Bluegrass Paddock', 'Students drum a gallop on the bleachers while the band bugler calls the team to the floor.'],
  'col-6-2': ['Falls Crossing Gym', 'At halftime the rowing club turns a brass helm to steer the team toward the opposite basket.'],
  'col-6-3': ['Sunball Forum', 'Students flash gold cards to light up a giant sphere behind the basket after every three.'],
  'col-6-4': ['Lookout Bend', 'A freshman drops a foam anchor from the balcony for the first defensive stop of each half.'],
  'col-6-5': ['Blue Ridge Observatory', 'The astronomy club maps every made three as a star on a midnight canvas.'],
  'col-6-6': ['Ohio Bank Fieldhouse', 'Seniors press a sycamore leaf from the riverbank between the pages of their last home program.'],

  // Great Lakes
  'col-7-1': ['Riverfront Wind Tunnel', 'Auto club students rev their voices from idle to full throttle as the point guard crosses midcourt.'],
  'col-7-2': ['Grand River Boathouse', 'A flotilla of paper boats bearing player numbers fills the lobby fountain each tournament week.'],
  'col-7-3': ['Maumee Hot Shop', 'Student artists blow a glass ball for the teammate with the most assists each season.'],
  'col-7-4': ['Cuyahoga Windmill', 'Rows of students flip white cards in sequence to roll a snow squall across the stands.'],
  'col-7-5': ['Niagara Spray Hall', 'At halftime the drumline recreates the roar of the falls with brushes on overturned buckets.'],
  'col-7-6': ['Presque Isle Terminal', 'A student conductor punches souvenir tickets for everyone who stays through the final horn.'],

  // Midwest
  'col-8-1': ['Loop Thunder Hall', 'A storm of finger snaps builds into a stomping beat as the skyline backdrop lights up.'],
  'col-8-2': ['Illinois River Lodge', 'The hiking club leads a sunrise climb up the bluffs on the morning of the home opener.'],
  'col-8-3': ['Circle Post Arena', 'A student on horseback delivers the first game ball of the season to the front steps.'],
  'col-8-4': ['Three Rivers Stockade', 'Students raise cardboard battlements along the railing whenever the visitors call a timeout.'],
  'col-8-5': ['Compass Dome', 'Four sections call out the cardinal directions before the whole crowd shouts the name of the starting center.'],
  'col-8-6': ['Ox Bend Furnace', 'The student drumline strikes lengths of scrap pipe in a rolling rhythm after every offensive rebound.'],

  // Upper Lakes
  'col-9-1': ['Menomonee Launchpad', 'Students count down from ten as a model rocket rises toward the rafters on a pulley.'],
  'col-9-2': ['Two Lakes Trading Hall', 'Two seniors shoulder a birch canoe between the lakes with the game ball tucked inside.'],
  'col-9-3': ['Fox River Quarry', 'Fans lift yellow foam mallets and bring them down together after each blocked shot.'],
  'col-9-4': ['Lift Span Arena', 'A row of students slowly raises a cardboard lift bridge to let the team run through.'],
  'col-9-5': ['Stone Arch Gym', 'A freshman rings the old flour mill bell once for each graduating player on senior night.'],
  'col-9-6': ['Prairie Spur Fieldhouse', 'Students weave wheat into hatbands and tip their hats to the visiting band before tipoff.'],

  // Prairie
  'col-10-1': ['Dome Hill Pavilion', 'The baking club sells cinnamon fireballs at halftime to fund band trips to the conference tournament.'],
  'col-10-2': ['Missouri Bend Hall', 'Students tie ribbons to the campus cottonwood for every mile the team travels in March.'],
  'col-10-3': ['Quartzite Roost', 'A student drummer taps out a falcon call on pink river stones before the starters emerge.'],
  'col-10-4': ['Capitol Launch Hall', 'Engineering students build a cardboard rocket tall enough to mark every win with a new stage.'],
  'col-10-5': ['Kaw Trail Pavilion', 'First-year fans follow chalk compass arrows through campus to find the student entrance on opening night.'],
  'col-10-6': ['Forks of the River Gym', 'A painted foam boulder travels overhead from the back row to the band after every scoring run.'],

  // Crossroads
  'col-11-1': ['Westbank Arch Hall', 'Geography students ink the route to each away win on a wall map inside the arch.'],
  'col-11-2': ['Union Platform', 'The jazz ensemble answers every three with three rising notes from the student balcony.'],
  'col-11-3': ['Clocktower Basin', 'The last relay runner from each dorm carries a painted anchor around the courthouse square on game day.'],
  'col-11-4': ['Gusher Row Arena', 'Students in work shirts add another rung to a model oil derrick for each conference victory.'],
  'col-11-5': ['Prairie Bloom Court', 'Fans open paper blossoms along the front rail until the whole tree is pink by halftime.'],
  'col-11-6': ['Big Rock Landing', 'The student choir hums a single note while hundreds of paper wings beat in time.'],

  // Lone Star
  'col-12-1': ['Trinity Star Forum', 'The campus radio crew beams the pregame show from a silver ball above the student section.'],
  'col-12-2': ['Stockyard Casting Hall', 'Students stamp their class brand onto a leather banner before each home opener.'],
  'col-12-3': ['Capitol Vortex', 'Two student guitarists trade solos while the front rows twist purple streamers into a funnel.'],
  'col-12-4': ['Mission Reach Courtyard', 'Each starter taps a little cast bell in the tunnel and the student section echoes its pitch.'],
  'col-12-5': ['Bayou Rig Hall', 'Students in green hard hats deliver a mock drilling report when the home lead hits double digits.'],
  'col-12-6': ['Franklin Star Fieldhouse', 'Students unfurl a sail beneath the mountain star for the last home game of the season.'],

  // Mountain
  'col-13-1': ['Front Range Terrace', 'Only the top rows wear white, tracing a jagged line of snowy peaks around the bowl.'],
  'col-13-2': ['Red Spires Court', 'Climbing partners knot a pair of orange laces together at the gate before rivalry games.'],
  'col-13-3': ['Wasatch Organ Hall', 'Music students play a chord on tuned pipes as the team returns from the locker room.'],
  'col-13-4': ['Junction Roundhouse', 'Students wave striped caps while a four-piece brass section imitates a train pulling into the station.'],
  'col-13-5': ['Foothills Hearth', 'Ceramics students fire a brick with the senior class record for the courtyard wall each spring.'],
  'col-13-6': ['Five Valleys Wheelhouse', 'Each dorm paints a different valley on one blade of the windmill behind the student section.'],

  // Southwest
  'col-14-1': ['Sandia Tram Hall', 'A miniature cable car delivers the lineup card from the balcony to the student announcer.'],
  'col-14-2': ['Adobe Cut Pavilion', 'Art students trade handmade turquoise tiles painted with the jersey numbers of their favorite players.'],
  'col-14-3': ['Valley Rain Court', 'Fans rub their palms together like falling rain until the bass drum delivers a thunderclap.'],
  'col-14-4': ['Catalina Ledge', 'Students perch in a crouch behind the basket and spring upright on the first home rebound.'],
  'col-14-5': ['Neon Spur Gym', 'A rider in a silver cape leads a dusk parade of student cyclists to the arena.'],
  'col-14-6': ['Truckee Arch House', 'Freshmen hang windsocks from the river bridge to welcome the team back from long road trips.'],

  // Pacific South
  'col-15-1': ['Sunset Bluff Hall', 'The surf club draws a giant pine in wet sand before the first home game each winter.'],
  'col-15-2': ['Breakbulk Pavilion', 'The student section folds cargo labels into wings and pins them to denim jackets on game day.'],
  'col-15-3': ['Orange Grove Hangar', 'Aerospace students launch paper rockets through a gold hoop in the annual halftime distance contest.'],
  'col-15-4': ['Valley Packinghouse', 'Each student brings an orange to fill the crates bound for the campus pantry after the game.'],
  'col-15-5': ['Kern Pump House', 'The front row mimics nodding pumpjacks to the beat of a student country band.'],
  'col-15-6': ['Channel Steps Arena', 'The student choir sings from the mission steps at sunset before the last conference game.'],

  // Pacific North
  'col-16-1': ['Capitol Rail Yard', 'Students ride the same light rail car to opening night, wearing gold gloves on their shooting hands.'],
  'col-16-2': ['Estuary Crane Hall', 'Two student crews race to tie a bowline in thick dock rope during the first timeout.'],
  'col-16-3': ['Willamette Sky Bowl', 'Distance runners carry a glowing ball over the river bridge to finish the opening night relay.'],
  'col-16-4': ['Rosebank Canopy', 'Each dorm paints a different city bridge on a wooden leaf for the student section mural.'],
  'col-16-5': ['Capitol Bower', 'Each graduating student leaves a paper rose on their seat for the next class of fans.'],
  'col-16-6': ['Falls Launch Deck', 'The physics club times a model rocket racing a basketball down parallel wires over the concourse.'],
};
