-- Year 8 Databases and SQL: tblMusic practice database
-- HOW TO USE: copy ALL of this text, paste it into the editor at https://sqliteonline.com/ and press Run.
-- Then test it with:  SELECT * FROM tblMusic;   (you should see 20 records)
-- Note: Streams and TrackLength are practice values, not real statistics.

DROP TABLE IF EXISTS tblMusic;

CREATE TABLE tblMusic (
  TrackID     INTEGER PRIMARY KEY,
  Title       TEXT,
  Artist      TEXT,
  Genre       TEXT,
  TrackLength REAL,
  Streams     INTEGER,
  Grammy      TEXT
);

INSERT INTO tblMusic (TrackID, Title, Artist, Genre, TrackLength, Streams, Grammy) VALUES (1, 'Shut Up', 'Stormzy', 'Grime', 3.06, 33000, 'No');
INSERT INTO tblMusic (TrackID, Title, Artist, Genre, TrackLength, Streams, Grammy) VALUES (2, 'Vossi Bop', 'Stormzy', 'Grime', 3.16, 41000, 'No');
INSERT INTO tblMusic (TrackID, Title, Artist, Genre, TrackLength, Streams, Grammy) VALUES (3, 'Big for Your Boots', 'Stormzy', 'Grime', 3.24, 29000, 'No');
INSERT INTO tblMusic (TrackID, Title, Artist, Genre, TrackLength, Streams, Grammy) VALUES (4, 'Doja', 'Central Cee', 'Rap', 1.37, 45000, 'No');
INSERT INTO tblMusic (TrackID, Title, Artist, Genre, TrackLength, Streams, Grammy) VALUES (5, 'Obsessed With You', 'Central Cee', 'Rap', 1.52, 36000, 'No');
INSERT INTO tblMusic (TrackID, Title, Artist, Genre, TrackLength, Streams, Grammy) VALUES (6, 'Starlight', 'Dave', 'Rap', 3.30, 26000, 'No');
INSERT INTO tblMusic (TrackID, Title, Artist, Genre, TrackLength, Streams, Grammy) VALUES (7, 'Shape of You', 'Ed Sheeran', 'Pop', 3.53, 61000, 'Yes');
INSERT INTO tblMusic (TrackID, Title, Artist, Genre, TrackLength, Streams, Grammy) VALUES (8, 'Perfect', 'Ed Sheeran', 'Pop', 4.23, 47000, 'No');
INSERT INTO tblMusic (TrackID, Title, Artist, Genre, TrackLength, Streams, Grammy) VALUES (9, 'Hello', 'Adele', 'Pop', 4.55, 44000, 'Yes');
INSERT INTO tblMusic (TrackID, Title, Artist, Genre, TrackLength, Streams, Grammy) VALUES (10, 'Bad Guy', 'Billie Eilish', 'Pop', 3.14, 58000, 'Yes');
INSERT INTO tblMusic (TrackID, Title, Artist, Genre, TrackLength, Streams, Grammy) VALUES (11, 'Flowers', 'Miley Cyrus', 'Pop', 3.20, 55000, 'Yes');
INSERT INTO tblMusic (TrackID, Title, Artist, Genre, TrackLength, Streams, Grammy) VALUES (12, 'Espresso', 'Sabrina Carpenter', 'Pop', 2.55, 49000, 'Yes');
INSERT INTO tblMusic (TrackID, Title, Artist, Genre, TrackLength, Streams, Grammy) VALUES (13, 'Kill Bill', 'SZA', 'R&B', 2.33, 37000, 'No');
INSERT INTO tblMusic (TrackID, Title, Artist, Genre, TrackLength, Streams, Grammy) VALUES (14, 'Snooze', 'SZA', 'R&B', 3.21, 30000, 'Yes');
INSERT INTO tblMusic (TrackID, Title, Artist, Genre, TrackLength, Streams, Grammy) VALUES (15, 'Last Last', 'Burna Boy', 'AfroBeats', 2.52, 48000, 'No');
INSERT INTO tblMusic (TrackID, Title, Artist, Genre, TrackLength, Streams, Grammy) VALUES (16, 'City Boys', 'Burna Boy', 'AfroBeats', 2.43, 31000, 'No');
INSERT INTO tblMusic (TrackID, Title, Artist, Genre, TrackLength, Streams, Grammy) VALUES (17, 'On the Low', 'Burna Boy', 'AfroBeats', 3.05, 27000, 'No');
INSERT INTO tblMusic (TrackID, Title, Artist, Genre, TrackLength, Streams, Grammy) VALUES (18, 'Water', 'Tyla', 'AfroBeats', 3.20, 52000, 'Yes');
INSERT INTO tblMusic (TrackID, Title, Artist, Genre, TrackLength, Streams, Grammy) VALUES (19, 'Essence', 'Wizkid', 'AfroBeats', 4.08, 39000, 'No');
INSERT INTO tblMusic (TrackID, Title, Artist, Genre, TrackLength, Streams, Grammy) VALUES (20, 'Calm Down', 'Rema', 'AfroBeats', 3.59, 46000, 'No');
