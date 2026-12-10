// Test-only coordinated inventory reservations. Production writers use lifecycle.py.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import { join } from 'node:path';

/**
 * Reserve one fixture's canonical record and lock exclusively. Keep its identity in the private
 * registry until disposal: after a hard stop, temporary-directory cleanup cannot recycle that
 * inode into a real checkout. An explicit checkout is used only to exercise reservation collisions.
 */
export function reserveRegistryRecord(checkout) {
    // Match pwd.getpwuid(geteuid()).pw_dir exactly, including a symlinked account-home spelling.
    const registry = join(os.userInfo().homedir, '.codemastery-e2e'), runs = join(registry, 'runs');
    for (const directory of [registry, runs]) {
        try { fs.mkdirSync(directory, { mode: 0o700 }); } catch (error) { if (error.code !== 'EEXIST') throw error; }
        const info = fs.lstatSync(directory);
        assert.ok(info.isDirectory() && !info.isSymbolicLink() && info.uid === process.geteuid()
            && (info.mode & 0o777) === 0o700, 'the account registry must already be private and owned');
    }
    let owner = checkout === undefined ? fs.mkdtempSync(join(registry, 'fixture-owner-')) : null;
    const owned = [];
    const dispose = () => {
        // Keep the directory identity reserved if any file cannot be removed; disposal can retry.
        while (owned.length) { fs.rmSync(owned.at(-1), { force: true }); owned.pop(); }
        if (owner !== null) { fs.rmdirSync(owner); owner = null; }
    };
    try {
        checkout = fs.realpathSync(owner ?? checkout);
        const info = fs.lstatSync(checkout), { dev, ino } = info, key = `${dev}-${ino}`;
        assert.ok(info.isDirectory() && info.uid === process.geteuid(), 'the fixture directory must be owned');
        const file = join(runs, `${key}.json`), lock = join(runs, `.${key}.json.lock`);
        for (const path of [file, lock]) {
            const handle = fs.openSync(path, 'wx', 0o600);
            owned.push(path);
            fs.closeSync(handle);
        }
        return { checkout, file, lock, key, dev, ino, dispose };
    } catch (error) { dispose(); throw error; }
}
