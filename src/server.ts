import 'dotenv/config';
import app from './app';

const PORT = process.env.PORT || 3000;

if (!process.env.TMDB_API_KEY) {
    console.warn('TMDB_API_KEY is not set. Add it to a .env file (see README.md).');
}

app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});
