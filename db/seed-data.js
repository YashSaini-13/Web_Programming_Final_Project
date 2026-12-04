// Sample data for PitchWire. Team and player names are real, but the
// appearance / goal / assist numbers and the match fixtures are SAMPLE data
// made up for the class project (not live statistics).

const teams = [
  // [name, league, country]
  ['Arsenal', 'Premier League', 'England'],
  ['Liverpool', 'Premier League', 'England'],
  ['Manchester City', 'Premier League', 'England'],
  ['Chelsea', 'Premier League', 'England'],
  ['Manchester United', 'Premier League', 'England'],
  ['Tottenham Hotspur', 'Premier League', 'England'],

  ['Real Madrid', 'La Liga', 'Spain'],
  ['Barcelona', 'La Liga', 'Spain'],
  ['Atlético Madrid', 'La Liga', 'Spain'],
  ['Sevilla', 'La Liga', 'Spain'],
  ['Real Sociedad', 'La Liga', 'Spain'],
  ['Athletic Club', 'La Liga', 'Spain'],

  ['Inter Miami', 'MLS', 'USA'],
  ['LAFC', 'MLS', 'USA'],
  ['Atlanta United', 'MLS', 'USA'],
  ['Seattle Sounders', 'MLS', 'USA'],
  ['LA Galaxy', 'MLS', 'USA'],
  ['New York Red Bulls', 'MLS', 'USA'],

  ['Argentina', 'International', 'Argentina'],
  ['Brazil', 'International', 'Brazil'],
  ['France', 'International', 'France'],
  ['United States', 'International', 'USA'],
  ['England', 'International', 'England'],
  ['Spain', 'International', 'Spain'],
];

const players = [
  // [name, team, position, nationality, appearances, goals, assists]
  ['Bukayo Saka', 'Arsenal', 'Forward', 'England', 14, 6, 7],
  ['Martin Ødegaard', 'Arsenal', 'Midfielder', 'Norway', 13, 3, 6],
  ['Mohamed Salah', 'Liverpool', 'Forward', 'Egypt', 15, 9, 8],
  ['Virgil van Dijk', 'Liverpool', 'Defender', 'Netherlands', 15, 2, 1],
  ['Erling Haaland', 'Manchester City', 'Forward', 'Norway', 15, 16, 3],
  ['Phil Foden', 'Manchester City', 'Midfielder', 'England', 12, 4, 5],
  ['Cole Palmer', 'Chelsea', 'Midfielder', 'England', 14, 7, 6],
  ['Bruno Fernandes', 'Manchester United', 'Midfielder', 'Portugal', 15, 5, 9],
  ['Dominic Solanke', 'Tottenham Hotspur', 'Forward', 'England', 13, 5, 2],

  ['Kylian Mbappé', 'Real Madrid', 'Forward', 'France', 14, 13, 4],
  ['Vinícius Júnior', 'Real Madrid', 'Forward', 'Brazil', 13, 7, 6],
  ['Jude Bellingham', 'Real Madrid', 'Midfielder', 'England', 12, 4, 5],
  ['Lamine Yamal', 'Barcelona', 'Forward', 'Spain', 13, 8, 9],
  ['Robert Lewandowski', 'Barcelona', 'Forward', 'Poland', 14, 11, 3],
  ['Raphinha', 'Barcelona', 'Forward', 'Brazil', 13, 7, 8],
  ['Julián Álvarez', 'Atlético Madrid', 'Forward', 'Argentina', 14, 8, 4],

  ['Lionel Messi', 'Inter Miami', 'Forward', 'Argentina', 28, 22, 15],
  ['Son Heung-min', 'LAFC', 'Forward', 'South Korea', 26, 14, 11],
  ['Denis Bouanga', 'LAFC', 'Forward', 'Gabon', 27, 17, 6],
  ['Miguel Almirón', 'Atlanta United', 'Midfielder', 'Paraguay', 27, 9, 8],
  ['Jordan Morris', 'Seattle Sounders', 'Forward', 'USA', 25, 10, 5],
];

module.exports = { teams, players };
