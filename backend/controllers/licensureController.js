const { client } = require('../config/db');

const TABLE = 'licensure_by_region';

// Import PSA licensure CSV
const importDataset = async (req, res) => {
    try {
        const { csv } = req.body;

        if (!csv || typeof csv !== 'string') {
            return res.status(400).json({ message: 'CSV data is required' });
        }

        const lines = csv
            .split(/\r?\n/)
            .map(line => line.trim())
            .filter(line => line !== '');

        if (lines.length < 4) {
            return res.status(400).json({ message: 'CSV must have enough rows to parse' });
        }

        // PSA file structure:
        // line 0 = title
        // line 1 = blank
        // line 2 = years header
        const headerCols = lines[2].split(',').map(c => (c || '').replace(/"/g, '').trim());
        const years = headerCols.slice(1).map(y => parseInt(y, 10));

        let inserted = 0;
        const queries = [];

        for (let i = 3; i < lines.length; i++) {
            const cols = lines[i].split(',').map(c => (c || '').replace(/"/g, '').trim());

            if (!cols.length) continue;

            let region = (cols[0] || '').trim();

            // Stop/skip footer and metadata rows
            if (
                !region ||
                region.startsWith('.. - Data not available') ||
                region.startsWith('... - Data not yet available') ||
                region.startsWith('Latest update:') ||
                region.startsWith('Source:') ||
                region.startsWith('Contact:') ||
                region.startsWith('Units:') ||
                region.startsWith('Internal reference code:') ||
                region.includes('Philippine Statistics Authority') ||
                region.includes('Commission on Higher Education') ||
                region.includes('Quezon City') ||
                region.includes('sdsd.staff@')
            ) {
                continue;
            }

            region = region.replace(/^\.\./, '').trim();

            if (!region) continue;

            for (let j = 1; j < cols.length && j <= years.length; j++) {
                const year = years[j - 1];
                const rawVal = (cols[j] || '').trim();

                if (!year || rawVal === '..' || rawVal === '...' || rawVal === '') continue;

                const percentage = parseFloat(rawVal);

                if (isNaN(percentage)) continue;

                queries.push({
                    query: `INSERT INTO ${TABLE} (region, year, percentage) VALUES (?, ?, ?)`,
                    params: [region, year, percentage],
                });

                inserted++;
            }
        }

        const BATCH_SIZE = 30;
        for (let i = 0; i < queries.length; i += BATCH_SIZE) {
            const batch = queries.slice(i, i + BATCH_SIZE);
            await client.batch(batch, { prepare: true });
        }

        res.json({ message: `Imported ${inserted} data points` });
    } catch (error) {
        console.error('Import error:', error);
        res.status(500).json({ message: error.message });
    }
};

const getRegions = async (req, res) => {
    try {
        const result = await client.execute(`SELECT DISTINCT region FROM ${TABLE}`);
        const regions = result.rows.map(r => r.region).sort();
        res.json(regions);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

const getByRegion = async (req, res) => {
    try {
        const region = req.params.region.trim();

        const result = await client.execute(
            `SELECT * FROM ${TABLE} WHERE region = ?`,
            [region],
            { prepare: true }
        );

        const data = result.rows.map(r => ({
            region: r.region,
            year: r.year,
            percentage: r.percentage,
        }));

        res.json(data);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

const getOne = async (req, res) => {
    try {
        const { region, year } = req.params;

        const result = await client.execute(
            `SELECT * FROM ${TABLE} WHERE region = ? AND year = ?`,
            [region.trim(), parseInt(year)],
            { prepare: true }
        );

        if (result.rowLength === 0) {
            return res.status(404).json({ message: 'Data point not found' });
        }

        const row = result.rows[0];
        res.json({
            region: row.region,
            year: row.year,
            percentage: row.percentage,
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

const createOne = async (req, res) => {
    try {
        const { region, year, percentage } = req.body;

        if (!region || year == null || percentage == null) {
            return res.status(400).json({ message: 'Region, year, and percentage are required' });
        }

        await client.execute(
            `INSERT INTO ${TABLE} (region, year, percentage) VALUES (?, ?, ?)`,
            [region.trim(), parseInt(year), parseFloat(percentage)],
            { prepare: true }
        );

        res.status(201).json({
            region: region.trim(),
            year: parseInt(year),
            percentage: parseFloat(percentage),
        });
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
};

const updateOne = async (req, res) => {
    try {
        const { region, year } = req.params;
        const { percentage } = req.body;

        if (percentage == null) {
            return res.status(400).json({ message: 'Percentage is required' });
        }

        const existing = await client.execute(
            `SELECT * FROM ${TABLE} WHERE region = ? AND year = ?`,
            [region.trim(), parseInt(year)],
            { prepare: true }
        );

        if (existing.rowLength === 0) {
            return res.status(404).json({ message: 'Data point not found' });
        }

        await client.execute(
            `UPDATE ${TABLE} SET percentage = ? WHERE region = ? AND year = ?`,
            [parseFloat(percentage), region.trim(), parseInt(year)],
            { prepare: true }
        );

        res.json({
            region: region.trim(),
            year: parseInt(year),
            percentage: parseFloat(percentage),
        });
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
};

const deleteOne = async (req, res) => {
    try {
        const { region, year } = req.params;

        const existing = await client.execute(
            `SELECT * FROM ${TABLE} WHERE region = ? AND year = ?`,
            [region.trim(), parseInt(year)],
            { prepare: true }
        );

        if (existing.rowLength === 0) {
            return res.status(404).json({ message: 'Data point not found' });
        }

        await client.execute(
            `DELETE FROM ${TABLE} WHERE region = ? AND year = ?`,
            [region.trim(), parseInt(year)],
            { prepare: true }
        );

        res.json({ message: 'Deleted successfully' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

module.exports = {
    importDataset,
    getRegions,
    getByRegion,
    getOne,
    createOne,
    updateOne,
    deleteOne,
};