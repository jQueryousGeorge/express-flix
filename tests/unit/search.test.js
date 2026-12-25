/**
 * @jest-environment jsdom
 */

describe('Search Functionality', () => {
    let searchForm;
    let searchInput;
    let loadingState;
    let searchButton;

    const submit = () => searchForm.dispatchEvent(new Event('submit', { cancelable: true }));
    const flush = () => new Promise(resolve => setTimeout(resolve, 0));

    beforeEach(() => {
        window.history.replaceState({}, '', '/');
        document.body.innerHTML = `
            <form id="searchForm">
                <input id="searchInput" type="search">
                <select name="searchType">
                    <option value="movie">Movies</option>
                    <option value="tv">TV Shows</option>
                </select>
                <button id="searchButton" type="submit">Search</button>
            </form>
            <div id="loadingState" class="hidden"></div>
            <div id="resultsSection"></div>
        `;

        searchForm = document.getElementById('searchForm');
        searchInput = document.getElementById('searchInput');
        loadingState = document.getElementById('loadingState');
        searchButton = document.getElementById('searchButton');

        global.fetch = jest.fn().mockResolvedValue({
            ok: true,
            text: () => Promise.resolve('<div id="resultsSection">Test results</div>')
        });

        // Load the real script against this page
        jest.resetModules();
        require('../../public/js/search.js');
    });

    test('shows the loading state only while searching', async () => {
        searchInput.value = 'test movie';
        submit();

        expect(loadingState.classList.contains('hidden')).toBe(false);
        expect(searchButton.disabled).toBe(true);

        await flush();

        expect(loadingState.classList.contains('hidden')).toBe(true);
        expect(searchButton.disabled).toBe(false);
    });

    test('empty search does not fetch', () => {
        searchInput.value = '   ';
        submit();

        expect(global.fetch).not.toHaveBeenCalled();
    });

    test('successful search updates the URL and results', async () => {
        searchInput.value = 'test show';
        document.querySelector('select').value = 'tv';
        submit();
        await flush();

        expect(window.location.search).toBe('?query=test+show&searchType=tv');
        expect(document.getElementById('resultsSection').innerHTML).toBe('Test results');
    });

    test('failed search shows an error and re-enables the button', async () => {
        global.fetch.mockResolvedValue({ ok: false, status: 502 });
        searchInput.value = 'test movie';
        submit();
        await flush();

        expect(document.body.textContent).toContain('An error occurred while searching');
        expect(searchButton.disabled).toBe(false);
    });
});
