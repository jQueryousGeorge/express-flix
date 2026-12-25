/**
 * @jest-environment jsdom
 */

// tests/unit/search.test.ts

describe('Search Functionality', () => {
    const fetchMock = jest.fn();
    let searchForm: HTMLFormElement;
    let searchInput: HTMLInputElement;
    let searchButton: HTMLButtonElement;
    let loadingState: HTMLElement;

    const submit = () => searchForm.dispatchEvent(new Event('submit', { cancelable: true }));
    const flush = () => new Promise(resolve => setTimeout(resolve, 0));
    const page = (results: string) => ({
        ok: true,
        text: () => Promise.resolve(`<div id="resultsSection">${results}</div>`)
    });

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

        searchForm = document.querySelector('#searchForm')!;
        searchInput = document.querySelector('#searchInput')!;
        searchButton = document.querySelector('#searchButton')!;
        loadingState = document.querySelector('#loadingState')!;

        fetchMock.mockReset().mockResolvedValue(page('Test results'));
        global.fetch = fetchMock;

        // Load the real script against this page
        jest.resetModules();
        require('../../client/search');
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

        expect(fetchMock).not.toHaveBeenCalled();
    });

    test('successful search updates the URL and results', async () => {
        searchInput.value = 'test show';
        document.querySelector('select')!.value = 'tv';
        submit();
        await flush();

        expect(window.location.search).toBe('?query=test+show&searchType=tv');
        expect(document.querySelector('#resultsSection')!.innerHTML).toBe('Test results');
    });

    test('failed search shows an error and re-enables the button', async () => {
        fetchMock.mockResolvedValue({ ok: false, status: 502 });
        searchInput.value = 'test movie';
        submit();
        await flush();

        expect(document.querySelector('[role="alert"]')!.textContent).toContain('An error occurred while searching');
        expect(searchButton.disabled).toBe(false);
    });

    test('a newer search replaces one still in flight', async () => {
        let finishFirst = (_response: object) => {};
        fetchMock
            .mockReturnValueOnce(new Promise(resolve => { finishFirst = resolve; }))
            .mockResolvedValueOnce(page('Second results'));

        searchInput.value = 'first';
        submit();
        searchInput.value = 'second';
        submit();
        await flush();
        finishFirst(page('First results'));
        await flush();

        expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true);
        expect(document.querySelector('#resultsSection')!.innerHTML).toBe('Second results');
        expect(document.querySelector('[role="alert"]')).toBeNull();
    });
});
