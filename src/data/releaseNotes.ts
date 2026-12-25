// Player-facing release notes for the content included in this build.
// Newest release first. Add a page (or pages) when batching verified changes;
// never describe a locked or experimental feature as playable.
export const releaseNotes = [
  {
    version:'0.1.12',
    title:'A clearer calendar and the Argentine Cup',
    date:'2026-12-25',
    pages:[{title:'Your season calendar',changes:[
      'The month calendar distinguishes actual league games, cup fixtures, playoffs, training, club administration and local observances.',
      'Choose a date and page through its events in a compact layout; a match with explicit league and cup purposes is one fixture, not two results.',
      'Unconfirmed dates stay labelled as such, and a local holiday does not automatically book a themed night.',
    ]},{title:'Argentine Midseason Cup',changes:[
      'New eligible Argentine GM careers include a midseason cup based on the completed first half of their league schedule.',
      'The qualified cup bracket opens actual dated matches, with a separate score, box report and cup result. It does not count cup-only games toward league standings.',
      'Existing Argentine careers without this cup format remain unchanged. Other optional cup and multiplayer modes are not activated.',
    ]}],
  },
  {
    version:'0.1.11',
    title:'Your club office and protected youth contact',
    date:'2026-12-25',
    pages:[{title:'Club office',changes:[
      'The GM office reflects completed facilities, from a home desk to an executive suite. Pending construction changes nothing until installation finishes.',
      'Original window illustrations reflect the club’s city and nation, with a neutral view for unmapped locations.',
      'Compact landscape tabs retain the room, confidence, club controls and eight office shortcuts.',
    ]},{title:'Protected youth contact',changes:[
      'Private GM messages and unsupervised one-to-one contact are unavailable for under-18 players or unverified ages.',
      'Development and wellbeing can be referred to the club office for a supervised guardian or approved youth-coach review. A referral is not permission or a sent private message.',
      'Protected historical conversations remain saved but are not surfaced. Adult and staff communications remain available.',
    ]}],
  },
  {
    version:'0.1.10',
    title:'Plan every minute',
    date:'2026-12-25',
    pages:[{title:'Lineup and rotations',changes:[
      'A regulation-proportioned court shows five starters with their planned minutes, and bench or reserve players can be swapped into the lineup.',
      'Adjust a player’s minutes while redistributing remaining regulation minutes; the manual minutes list is paginated.',
      'A rotation recommendation reflects the coaching staff’s knowledge, player skills, form, fatigue and workload.',
      'Generate a minute-by-minute timeline, view each quarter and schedule eligible substitutions for a selected stint.',
      'In live matches, injuries, foul-outs, workload limits, overtime and direct coaching can override the planned five.',
    ]},{title:'Matchday',changes:[
      'Choose 3D Court, 2D Court or Box Score Only without changing the match results. Live team numbers and player box scores follow the revealed action.',
      'Shot charts use recorded engine shot locations; player energy reflects the current workload and its performance effect.',
    ]},{title:'Coaching and scouting',changes:[
      'The playbook expands to 27 real set calls, including Chicago, Iverson, Pistol, Ghost, UCLA and Wedge.',
      'Registered league players have broad public estimates; documented appearances add evidence, and conflicting scouting reports retain their full uncertainty.',
    ]},{title:'A changing basketball world',changes:[
      'Individual aging curves vary by player; athletic and technical abilities develop and decline at different rates at future season boundaries.',
      'Successful rival clubs may invest in facilities over several seasons when their finances and board priorities permit. Upgrades take time.',
      'Online multiplayer remains locked pending separate private testing.',
    ]}],
  },
  {
    version:'0.1.9',
    title:'Expanded basketball playbook',
    date:'2026-12-25',
    pages:[{title:'Coaching depth',changes:[
      'Choose 21 featured set plays, including screening, cuts, post, isolation, zone attacks and press break.',
      'New calls change recorded plan selection and shot preferences without guaranteeing a successful possession.',
      'The Tactics playbook shows original diagrams, alternative defensive reads, personnel fit, risk and coaching references.',
      'Adjust set-play frequency from 0–100% in Tactics, Coach Live and charged timeouts; Auto retains the original weighting.',
      'Choose five default offensive systems: balanced, 5-out cut and replace, 5-out screen away, 4-out 1-in motion and continuity ball screen. These control real movement when no set is called.',
    ]},{title:'Scouting and scoring',changes:[
      'Player profiles include plan commitment, improvisation and team-first tendencies, with scouting ranges for other clubs and actual effects on the new tactical decisions.',
      'Scouts record written strengths, concerns and a future-peak projection, including college draft assessments and cautious comparisons with current teammates.',
      'Choose inside or outside scoring emphasis, top three available scorers or up to five specific targets without forcing bad shots.',
    ]}],
  },
  {
    version: '0.1.8',
    title: 'Your club at practice',
    date: '2026-12-25',
    pages: [{
      title: 'Living main menu',
      changes: [
        'Return to the title menu to see the saved club at its actual arena.',
        'On capable devices, healthy starters and substitutes practise in home and away kits using the lightweight match renderer.',
        'The background never changes your career, and automatically uses still art when 3D is unavailable or motion is reduced.',
        'Choose Auto, 3D or Static in Game preferences.',
      ],
    }],
  },
  {
    version: '0.1.7',
    title: 'Studio opening and loading screen',
    date: '2026-12-25',
    pages: [{
      title: 'Game startup',
      changes: [
        'A branded loading screen appears before the game and saved career are ready.',
        'Animated court markings introduce the studio; the game logo then draws in and settles into the title menu.',
        'Skip intro, reduced motion and controller navigation remain available.',
      ],
    }],
  },
  {
    version: '0.1.6',
    title: 'Staff ranks and contract demands',
    date: '2026-12-25',
    pages: [{
      title: 'Staff economics',
      changes: [
        'Staff ranks reflect the skills needed for their actual role, from Developing through Elite.',
        'New contract demands account for role fit, club prestige and the staff member’s personality.',
        'Staff directory, recruitment advice, offers and budget checks use the same contextual wage estimates.',
        'Existing signed contracts and previously agreed offers retain their original terms.',
      ],
    }],
  },
  {
    version: '0.1.5',
    title: 'A new manager arrives',
    date: '2026-12-25',
    pages: [{
      title: 'Career opening',
      changes: [
        'Create a manager identity, background and skills before choosing a league and club.',
        'Compare offers using actual wage limits, staff budgets, arena fund, scouting allowance and available transfer allocation.',
        'Club and league reputation, predicted finish and a venue-tier court preview are visible before acceptance.',
        'The manager draft carries across club offers without writing a career until you accept.',
      ],
    },{
      title: 'People and honours',
      changes: [
        'Staff Overview lists actual staff slots, wages, vacancies and affordable recruitment suggestions.',
        'Club announcements, fictional fan and player reactions, and welcome messages reflect the actual appointment.',
        'A confirmed championship records a permanent honour, board and actual coaching congratulations, and a title notification.',
        'The office cabinet displays original trophy variants with competition and season labels. Other cups remain planned.',
      ],
    }],
  },
  {
    version: '0.1.4',
    title: 'One-screen job offers',
    date: '2026-12-25',
    pages: [{
      title: 'TV & Console layouts',
      changes: [
        'Club offers have six selectable pages for budget, squad, responsibilities, arena, kits and the career overview.',
        'Accept job and Back stay visible on normal-size TV and Console layouts.',
        'Browse every squad player with page controls; Y focuses Accept job and A confirms.',
        'Smaller screens and enlarged text retain the readable original scrolling layout.',
      ],
    }],
  },
  {
    version: '0.1.3',
    title: 'Controller navigation polish',
    date: '2026-12-25',
    pages: [{
      title: 'Controller & TV',
      changes: [
        'Back and Menu now close player and staff profiles correctly, so you can reopen the same profile.',
        'Cancelling a report discards unsent evidence; controller buttons cannot dismiss a pending submission.',
        'This is controller preparation, not a native Xbox release.',
      ],
    }],
  },
  {
    version: '0.1.2',
    title: 'Theme nights and playtest reports',
    date: '2026-12-25',
    pages: [{
      title: 'Club events & feedback',
      changes: [
        'Ten optional seasonal and regional theme nights for eligible home fixtures.',
        'Local holiday markers in the in-game calendar help plan promotions.',
        'Theme nights cost money and may lose money if attendance or merchandise sales disappoint.',
        'Report issues from the main menu, club screens and match screens; optionally preview a locally captured clip or attachment.',
        'Send reports to the private studio inbox where enabled, with download and email fallback. Special-edition kits and 3D arena dressing remain planned.',
      ],
    }],
  },
  {
    version: '0.1.1',
    title: 'Christmas GM update',
    date: '2026-12-25',
    pages: [
      {
        title: 'GM & club management',
        changes: [
          'A GM profile with starting backgrounds, custom skills, experience and progression.',
          'A compact GM Office, Inbox and searchable staff directory with affordability filters.',
          'Player role preferences affect morale and performance; persuade players to adapt.',
          'Youth academy guardians can discuss players with you or your youth coach.',
          'Kit and court sponsorships have binding season-long or multi-season contracts.',
        ],
      },
      {
        title: 'Match day & broadcast',
        changes: [
          'Optional quarter and half-time team talks; rule-based timeouts in supported leagues.',
          'League-specific matchday squad limits and local result-balance tracking.',
          'Venue-specific backboards and hoop mounts, including opaque sports-hall boards.',
          'Install arena cameras through the board to unlock additional replay angles.',
          'Automatic key-moment replays and player-specific highlights in match reports.',
        ],
      },
      {
        title: 'Presentation & future modes',
        changes: [
          'Recorded match highlights can appear in fictional club and fan social posts.',
          'GM Mode is playable; five planned game modes are clearly marked Coming Soon.',
          'Private shared-league testing now includes invitations, manager contacts and timed days. Online multiplayer is not available publicly yet.',
          'The main menu now shows the game version and this update history.',
        ],
      },
    ],
  },
] as const;
