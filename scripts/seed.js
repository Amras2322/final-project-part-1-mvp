const bcrypt = require('bcrypt');
const {
  sequelize, User, Game, PlaySession, PlayParticipant,
} = require('../src/database/models');
const { config } = require('../src/config');

// Demo accounts share one password so the API is easy to try after seeding.
// It is printed at the end of the run and documented in the README.
// Never reuse this value anywhere real.
const DEMO_PASSWORD = 'BoardGames123';



async function seedDatabase() {
  try {
    await sequelize.sync({ force: true });

    const password_hash = await bcrypt.hash(DEMO_PASSWORD, config.bcryptRounds);

    // --- Users (created first: sessions and participants reference them) ---
    const john = await User.create({
      username: 'john', display_name: 'John', password_hash, role: 'admin',
    });
    const alex = await User.create({
      username: 'alex', display_name: 'Alex', password_hash, role: 'user',
    });
    const sally = await User.create({
      username: 'sally', display_name: 'Sally', password_hash, role: 'user',
    });
    const hannah = await User.create({
      username: 'hannah', display_name: 'Hannah', password_hash, role: 'user',
    });

    // --- Games ---
    const catan = await Game.create({
      title: 'Catan', publisher: 'Catan Studio', min_players: 3, max_players: 4, is_cooperative: false,
    });
    const ticketToRide = await Game.create({
      title: 'Ticket to Ride', publisher: 'Days of Wonder', min_players: 2, max_players: 5, is_cooperative: false,
    });
    const pandemic = await Game.create({
      title: 'Pandemic', publisher: 'Z-Man Games', min_players: 2, max_players: 4, is_cooperative: true,
    });
    const wingspan = await Game.create({
      title: 'Wingspan', publisher: 'Stonemaier Games', min_players: 1, max_players: 5, is_cooperative: false,
    });
    const gloomhaven = await Game.create({
      title: 'Gloomhaven: Jaws of the Lion', publisher: 'Cephalofair Games', min_players: 1, max_players: 4, is_cooperative: true,
    });

    // --- Play sessions (each one references a game and the user who logged it) ---
    const catanGame1 = await PlaySession.create({
      play_date: '2026-11-08', location: 'John\'s apartment', notes: 'Closest game all night.',
      game_id: catan.id, logged_by: john.id,
    });
    const ticketGame1 = await PlaySession.create({
      play_date: '2026-11-15', location: 'Alex\'s house', notes: null,
      game_id: ticketToRide.id, logged_by: alex.id,
    });
    const pandemicWin = await PlaySession.create({
      play_date: '2026-11-21', location: 'Game night at the library', notes: 'Won with one outbreak to spare.',
      game_id: pandemic.id, logged_by: hannah.id,
    });
    const wingspanGame1 = await PlaySession.create({
      play_date: '2026-11-29', location: 'Hannah\'s house', notes: 'First game for Casey.',
      game_id: wingspan.id, logged_by: hannah.id,
    });
    const ticketTie = await PlaySession.create({
      play_date: '2026-12-05', location: 'John\'s apartment', notes: 'Tie at 71 points. Both players take the win.',
      game_id: ticketToRide.id, logged_by: john.id,
    });
    const catanUnfinished = await PlaySession.create({
      play_date: '2026-12-06', location: 'Sally\'s house', notes: 'Unfinished: called it after 90 minutes, no winner declared.',
      game_id: catan.id, logged_by: sally.id,
    });
    const gloomhavenLoss = await PlaySession.create({
      play_date: '2026-12-09', location: 'Sally\'s house', notes: 'Cooperative loss: scenario 3 failed one turn from the end.',
      game_id: gloomhaven.id, logged_by: sally.id,
    });
    const wingspanTwoPlayer = await PlaySession.create({
      play_date: '2026-12-11', location: 'Alex\'s house', notes: 'Quick two-player game.',
      game_id: wingspan.id, logged_by: alex.id,
    });

    // --- Participants ---
    // Registered users use user_id. Guests use guest_name and leave user_id empty.
    const participants = [
      // Catan game 1: 4 players, one winner, one guest
      { session_id: catanGame1.id, user_id: john.id, score: 12, is_winner: true },
      { session_id: catanGame1.id, user_id: alex.id, score: 10, is_winner: false },
      { session_id: catanGame1.id, guest_name: 'Riley', score: 9, is_winner: false },
      { session_id: catanGame1.id, user_id: sally.id, score: 8, is_winner: false },

      // Ticket to Ride game 1: 3 players, one winner, one guest
      { session_id: ticketGame1.id, user_id: alex.id, score: 87, is_winner: true },
      { session_id: ticketGame1.id, user_id: hannah.id, score: 79, is_winner: false },
      { session_id: ticketGame1.id, guest_name: 'Morgan', score: 64, is_winner: false },

      // Pandemic: cooperative win, so every player is a winner. Faction holds the character role.
      { session_id: pandemicWin.id, user_id: john.id, faction: 'Medic', is_winner: true },
      { session_id: pandemicWin.id, user_id: hannah.id, faction: 'Scientist', is_winner: true },
      { session_id: pandemicWin.id, user_id: sally.id, faction: 'Operations Expert', is_winner: true },

      // Wingspan game 1: 4 players, one winner, one guest
      { session_id: wingspanGame1.id, user_id: hannah.id, score: 73, is_winner: true },
      { session_id: wingspanGame1.id, user_id: sally.id, score: 68, is_winner: false },
      { session_id: wingspanGame1.id, guest_name: 'Casey', score: 61, is_winner: false },
      { session_id: wingspanGame1.id, user_id: alex.id, score: 59, is_winner: false },

      // Ticket to Ride tie: two winners at 71 points
      { session_id: ticketTie.id, user_id: john.id, score: 71, is_winner: true },
      { session_id: ticketTie.id, guest_name: 'Taylor', score: 71, is_winner: true },
      { session_id: ticketTie.id, user_id: alex.id, score: 66, is_winner: false },

      // Unfinished Catan: 3 players, no winner
      { session_id: catanUnfinished.id, user_id: john.id, score: null, is_winner: false },
      { session_id: catanUnfinished.id, user_id: alex.id, score: null, is_winner: false },
      { session_id: catanUnfinished.id, guest_name: 'Riley', score: null, is_winner: false },

      // Gloomhaven loss: cooperative game, zero winners
      { session_id: gloomhavenLoss.id, user_id: sally.id, faction: 'Hatchet', is_winner: false },
      { session_id: gloomhavenLoss.id, user_id: hannah.id, faction: 'Voidwarden', is_winner: false },

      // Wingspan two-player: one winner
      { session_id: wingspanTwoPlayer.id, user_id: alex.id, score: 62, is_winner: true },
      { session_id: wingspanTwoPlayer.id, user_id: sally.id, score: 58, is_winner: false },
    ];

    for (const participant of participants) {
      await PlayParticipant.create(participant);
    }

    console.log(
      `Seed complete: ${await User.count()} users, ${await Game.count()} games, `
      + `${await PlaySession.count()} play sessions, ${await PlayParticipant.count()} participants.`,
    );
    console.log(`Demo login: john (admin), alex, sally, hannah — password ${DEMO_PASSWORD}`);
  } catch (error) {
    console.error('Seed failed:', error.message);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}

seedDatabase();
