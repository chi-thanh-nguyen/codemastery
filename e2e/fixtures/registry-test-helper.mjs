// Test-only coordinated inventory reservations. Production writers use lifecycle.py.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import { basename, join } from 'node:path';

function syncDirectory(path) {
    const handle = fs.openSync(path, 'r');
    try { fs.fsyncSync(handle); } finally { fs.closeSync(handle); }
}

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
        const reservation = owner === null ? null : join(checkout, 'reservation.json');
        const proof = JSON.stringify({ schema: 'codemastery-e2e-test-reservation/1', key, owner: basename(checkout) });
        const reserve = (path) => {
            const handle = fs.openSync(path, 'wx', 0o600);
            owned.push(path);
            try { fs.writeFileSync(handle, proof); fs.fsyncSync(handle); } finally { fs.closeSync(handle); }
        };
        if (reservation !== null) {
            // Persist the original key before either entry: device numbers can change on reboot.
            reserve(reservation);
            syncDirectory(checkout);
            syncDirectory(registry);
        }
        // The placeholder and stable lock identify this fixture even before the inventory is seeded.
        for (const path of [file, lock]) reserve(path);
        return { checkout, reservation, file, lock, key, dev, ino, dispose };
    } catch (error) { dispose(); throw error; }
}
