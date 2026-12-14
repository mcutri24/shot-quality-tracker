/**
 * Bootstrap — screen navigation, state management, season manager, init.
 */
var SQT = window.SQT || {};

SQT.App = {
    currentScreen: 'home',
    currentGame: null,  // Active game object during tracking
    viewingSeasonId: null, // Non-null when browsing a historical season

    init: function() {
        // Run migration for existing data
        SQT.Storage.migrate();

        // Initialize modules
        SQT.Roster.init();
        SQT.Plays.init();

        // Bind home screen buttons
        this._bindHome();

        // Show home
        this.showScreen('home');
        this._updateSeasonRecord();
        this._updateSeasonName();
        this._checkActiveGame();

    },

    // ---- Screen Navigation ----
    showScreen: function(screenId) {
        // Clean up any stale overlays that might block UI
        var overlays = document.querySelectorAll('.player-drill-overlay, .playlist-overlay, .edit-poss-overlay');
        for (var o = 0; o < overlays.length; o++) {
            if (overlays[o].parentNode) overlays[o].parentNode.removeChild(overlays[o]);
        }

        var screens = document.querySelectorAll('.screen');
        for (var i = 0; i < screens.length; i++) {
            screens[i].classList.remove('active');
        }
        var el = document.getElementById(screenId + '-screen');
        if (el) {
            el.classList.add('active');
            this.currentScreen = screenId;
        }
        if (screenId === 'home') {
            this._checkActiveGame();
        }
    },

    // ---- Home Screen ----
    _bindHome: function() {
        var self = this;
        document.getElementById('btn-new-game').addEventListener('click', function() {
            if (self.viewingSeasonId) return; // Can't start games in historical season
            var active = SQT.Storage.getActiveSeason();
            if (!active) {
                SQT.App.toast('Create a season first');
                self.showScreen('seasons');
                self._renderSeasons();
                return;
            }
            self.showScreen('setup');
            if (SQT.Game) SQT.Game.initSetup();
        });
        document.getElementById('btn-roster').addEventListener('click', function() {
            if (self.viewingSeasonId) {
                SQT.Roster.viewSeason(self.viewingSeasonId);
            }
            self.showScreen('roster');
        });
        document.getElementById('btn-plays').addEventListener('click', function() {
            if (self.viewingSeasonId) {
                SQT.Plays.viewSeason(self.viewingSeasonId);
            }
            self.showScreen('plays');
        });
        document.getElementById('btn-history').addEventListener('click', function() {
            self.showScreen('history');
            if (SQT.Game) SQT.Game.renderHistory(self.viewingSeasonId || undefined);
        });
        document.getElementById('btn-season').addEventListener('click', function() {
            self.showScreen('dashboard');
            if (SQT.Dashboard) SQT.Dashboard.showSeason(self.viewingSeasonId || undefined);
        });
        document.getElementById('btn-seasons-mgr').addEventListener('click', function() {
            self._clearSeasonView();
            self.showScreen('seasons');
            self._renderSeasons();
        });

        // Back buttons
        document.getElementById('roster-back').addEventListener('click', function() {
            if (self.viewingSeasonId) {
                self._renderHomeForSeason(self.viewingSeasonId);
            } else {
                self.showScreen('home');
            }
        });
        document.getElementById('plays-back').addEventListener('click', function() {
            if (self.viewingSeasonId) {
                self._renderHomeForSeason(self.viewingSeasonId);
            } else {
                self.showScreen('home');
            }
        });
        document.getElementById('setup-back').addEventListener('click', function() {
            self.showScreen('home');
        });
        document.getElementById('history-back').addEventListener('click', function() {
            if (self.viewingSeasonId) {
                self._renderHomeForSeason(self.viewingSeasonId);
            } else {
                self.showScreen('home');
                self._updateSeasonRecord();
            }
        });
        document.getElementById('seasons-back').addEventListener('click', function() {
            self._clearSeasonView();
            self.showScreen('home');
            self._updateSeasonRecord();
            self._updateSeasonName();
        });
        document.getElementById('postgame-back').addEventListener('click', function() {
            SQT.App.showScreen('tracking');
        });

        // Viewing-season exit button
        document.getElementById('viewing-season-exit').addEventListener('click', function() {
            self._clearSeasonView();
            self.showScreen('seasons');
            self._renderSeasons();
        });

        // New season button
        document.getElementById('btn-new-season').addEventListener('click', function() {
            self._createNewSeason();
        });
        document.getElementById('btn-restore-backup').addEventListener('click', function() {
            SQT.Export.importJSON();
        });
    },

    _updateSeasonName: function(seasonId) {
        var el = document.getElementById('home-season-name');
        var season = null;
        if (seasonId) {
            var seasons = SQT.Storage.getSeasons();
            for (var i = 0; i < seasons.length; i++) {
                if (seasons[i].id === seasonId) { season = seasons[i]; break; }
            }
        } else {
            season = SQT.Storage.getActiveSeason();
        }
        if (season) {
            el.textContent = season.name;
            el.style.display = 'block';
        } else {
            el.textContent = 'No active season';
            el.style.display = 'block';
        }
    },

    _updateSeasonRecord: function(seasonId) {
        var sid = seasonId;
        if (!sid) {
            var active = SQT.Storage.getActiveSeason();
            sid = active ? active.id : null;
        }
        var games = sid ? SQT.Storage.getGamesBySeason(sid) : [];
        var wins = 0, losses = 0, ties = 0, totalPts = 0, totalPoss = 0;
        for (var i = 0; i < games.length; i++) {
            var g = games[i];
            if (g.result === 'W') wins++;
            else if (g.result === 'L') losses++;
            else if (g.result === 'T') ties++;
            if (g.possessions) {
                totalPoss += g.possessions.length;
                for (var j = 0; j < g.possessions.length; j++) {
                    totalPts += g.possessions[j].points || 0;
                }
            }
        }
        document.getElementById('season-wins').textContent = wins;
        document.getElementById('season-losses').textContent = losses + (ties > 0 ? '-' + ties : '');
        var ppp = totalPoss > 0 ? (totalPts / totalPoss).toFixed(2) : '—';
        document.getElementById('season-ppp').textContent = 'Season PPP: ' + ppp;
    },

    // ---- Historical Season Viewing ----
    _renderHomeForSeason: function(sid) {
        this.viewingSeasonId = sid;
        this.showScreen('home');
        this._updateSeasonName(sid);
        this._updateSeasonRecord(sid);

        // Show viewing banner
        var banner = document.getElementById('viewing-season-banner');
        var text = document.getElementById('viewing-season-text');
        var seasons = SQT.Storage.getSeasons();
        var sName = '';
        for (var i = 0; i < seasons.length; i++) {
            if (seasons[i].id === sid) { sName = seasons[i].name; break; }
        }
        text.textContent = 'Viewing: ' + sName;
        banner.style.display = 'flex';

        // Hide new game button and resume banner
        document.getElementById('btn-new-game').style.display = 'none';
        document.getElementById('resume-game-banner').style.display = 'none';

        // Hide seasons corner button while viewing
        document.getElementById('btn-seasons-mgr').style.display = 'none';
    },

    _clearSeasonView: function() {
        this.viewingSeasonId = null;

        // Restore home screen elements
        document.getElementById('viewing-season-banner').style.display = 'none';
        document.getElementById('btn-new-game').style.display = '';
        document.getElementById('btn-seasons-mgr').style.display = '';
    },

    _checkActiveGame: function() {
        var game = SQT.Storage.getActiveGame();
        var banner = document.getElementById('resume-game-banner');
        if (game && !game.result) {
            // There's an in-progress game
            var pts = 0;
            if (game.possessions) {
                for (var i = 0; i < game.possessions.length; i++) {
                    pts += game.possessions[i].points || 0;
                }
            }
            var poss = game.possessions ? game.possessions.length : 0;
            banner.innerHTML = '<div class="resume-info">' +
                '<div class="resume-title">Game in progress</div>' +
                '<div class="resume-detail">' +
                    (game.location === 'Away' ? '@ ' : 'vs ') + this._esc(game.opponent) +
                    ' &bull; ' + poss + ' poss &bull; ' + pts + ' pts' +
                '</div>' +
            '</div>' +
            '<span class="resume-arrow">&rarr;</span>';
            banner.style.display = 'flex';
            banner.onclick = function() {
                SQT.App._resumeGame(game);
            };
        } else {
            banner.style.display = 'none';
            // Clean up stale active game reference
            if (game && game.result) {
                SQT.Storage.setActiveGame(null);
            }
        }
    },

    _resumeGame: function(game) {
        this.currentGame = game;
        this.showScreen('tracking');
        if (SQT.Tracker) SQT.Tracker.start(game);
        this.toast('Game resumed!');
    },

    // ---- Season Manager ----
    _renderSeasons: function() {
        var self = this;
        var seasons = SQT.Storage.getSeasons();
        var activeId = (SQT.Storage.getActiveSeason() || {}).id;
        var content = document.getElementById('seasons-content');

        // Sort: active first, then newest
        seasons.sort(function(a, b) {
            if (a.id === activeId) return -1;
            if (b.id === activeId) return 1;
            return new Date(b.createdAt) - new Date(a.createdAt);
        });

        if (seasons.length === 0) {
            content.innerHTML = '<div class="history-empty">No seasons yet. Create your first season below!</div>';
            return;
        }

        var html = '';
        for (var i = 0; i < seasons.length; i++) {
            var s = seasons[i];
            var isActive = s.id === activeId;
            var games = SQT.Storage.getGamesBySeason(s.id);
            var wins = 0, losses = 0, ties = 0;
            for (var j = 0; j < games.length; j++) {
                if (games[j].result === 'W') wins++;
                else if (games[j].result === 'L') losses++;
                else if (games[j].result === 'T') ties++;
            }
            var statusBadge = isActive
                ? '<span class="season-badge active">ACTIVE</span>'
                : (s.endedAt ? '<span class="season-badge ended">ENDED</span>' : '<span class="season-badge">INACTIVE</span>');

            html += '<div class="season-item' + (isActive ? ' active' : '') + '" data-id="' + s.id + '">' +
                '<div class="season-info">' +
                    '<div class="season-name">' + this._esc(s.name) + ' ' + statusBadge + '</div>' +
                    '<div class="season-meta">' + games.length + ' game' + (games.length !== 1 ? 's' : '') + ' &bull; ' + wins + 'W-' + losses + 'L' + (ties > 0 ? '-' + ties + 'T' : '') + '</div>' +
                '</div>' +
                '<div class="season-actions">';

            if (isActive) {
                html += '<button class="btn-sm btn-end-season" data-id="' + s.id + '">End Season</button>';
            } else {
                html += '<button class="btn-sm btn-activate-season" data-id="' + s.id + '">Set Active</button>';
                html += '<button class="btn-sm btn-delete-season" data-id="' + s.id + '" style="color:var(--red);">Delete</button>';
            }

            html += '</div></div>';
        }
        content.innerHTML = html;

        // Bind actions — clicking a season shows its home view
        var items = content.querySelectorAll('.season-item');
        for (var k = 0; k < items.length; k++) {
            items[k].addEventListener('click', function(ev) {
                if (ev.target.closest('.season-actions')) return;
                var sid = this.getAttribute('data-id');
                // If this is the active season, just go home normally
                if (sid === activeId) {
                    self._clearSeasonView();
                    self.showScreen('home');
                    self._updateSeasonRecord();
                    self._updateSeasonName();
                } else {
                    self._renderHomeForSeason(sid);
                }
            });
        }

        var endBtns = content.querySelectorAll('.btn-end-season');
        for (var e = 0; e < endBtns.length; e++) {
            endBtns[e].addEventListener('click', function(ev) {
                ev.stopPropagation();
                if (confirm('End this season? You can still view its stats later.')) {
                    var sid = this.getAttribute('data-id');
                    var seasons2 = SQT.Storage.getSeasons();
                    for (var s2 = 0; s2 < seasons2.length; s2++) {
                        if (seasons2[s2].id === sid) {
                            seasons2[s2].endedAt = new Date().toISOString();
                            seasons2[s2].isActive = false;
                        }
                    }
                    SQT.Storage.saveSeasons(seasons2);
                    localStorage.removeItem(SQT.Storage.ACTIVE_SEASON_KEY);
                    SQT.App.toast('Season ended');
                    self._renderSeasons();
                }
            });
        }

        var actBtns = content.querySelectorAll('.btn-activate-season');
        for (var a = 0; a < actBtns.length; a++) {
            actBtns[a].addEventListener('click', function(ev) {
                ev.stopPropagation();
                var liveGame = SQT.Storage.getActiveGame();
                if (liveGame && !liveGame.result) {
                    SQT.App.toast('End the current game before switching seasons');
                    return;
                }
                var sid = this.getAttribute('data-id');
                var seasons2 = SQT.Storage.getSeasons();
                for (var s2 = 0; s2 < seasons2.length; s2++) {
                    seasons2[s2].isActive = (seasons2[s2].id === sid);
                    if (seasons2[s2].id === sid) {
                        seasons2[s2].endedAt = null;
                    }
                }
                SQT.Storage.saveSeasons(seasons2);
                SQT.Storage.setActiveSeason(sid);
                SQT.Roster.init();
                SQT.Plays.init();
                SQT.App.toast('Season activated');
                self._renderSeasons();
            });
        }

        var delBtns = content.querySelectorAll('.btn-delete-season');
        for (var d = 0; d < delBtns.length; d++) {
            delBtns[d].addEventListener('click', function(ev) {
                ev.stopPropagation();
                var sid = this.getAttribute('data-id');
                var seasonGames = SQT.Storage.getGamesBySeason(sid);
                var msg = 'Delete this season';
                if (seasonGames.length > 0) {
                    msg += ' and its ' + seasonGames.length + ' game' + (seasonGames.length !== 1 ? 's' : '') + '?';
                } else {
                    msg += '?';
                }
                msg += ' This cannot be undone.';
                if (confirm(msg)) {
                    // Delete games for this season
                    var allGames = SQT.Storage.getGames();
                    SQT.Storage.saveGames(allGames.filter(function(g) { return g.seasonId !== sid; }));
                    // Delete season roster, plays, and archive
                    localStorage.removeItem('sqt_roster_' + sid);
                    localStorage.removeItem('sqt_plays_' + sid);
                    localStorage.removeItem(SQT.Storage.ARCHIVE_KEY_PREFIX + sid);
                    // Delete season
                    var seasons2 = SQT.Storage.getSeasons();
                    SQT.Storage.saveSeasons(seasons2.filter(function(s2) { return s2.id !== sid; }));
                    SQT.App.toast('Season deleted');
                    self._renderSeasons();
                }
            });
        }
    },

    _createNewSeason: function() {
        var liveGame = SQT.Storage.getActiveGame();
        if (liveGame && !liveGame.result) {
            SQT.App.toast('End the current game before creating a new season');
            return;
        }
        var name = prompt('Season name (e.g. 2026-2027 NA Season):');
        if (!name || !name.trim()) return;

        var currentActive = SQT.Storage.getActiveSeason();
        var portRoster = false;
        var portPlays = false;
        var oldRoster = [];
        var oldPlays = [];

        if (currentActive) {
            // Offer to port roster and plays from previous season
            if (confirm('Copy roster from "' + currentActive.name + '" to the new season?')) {
                oldRoster = SQT.Storage.getRoster(currentActive.id);
                portRoster = true;
            }
            if (confirm('Copy plays from "' + currentActive.name + '" to the new season?')) {
                oldPlays = SQT.Storage.getPlays(currentActive.id);
                portPlays = true;
            }
            SQT.Storage.archiveSeason(currentActive.id);
        }

        var seasons = SQT.Storage.getSeasons();
        // Deactivate all
        for (var i = 0; i < seasons.length; i++) {
            seasons[i].isActive = false;
        }

        var newSeason = {
            id: SQT.Storage.uuid(),
            name: name.trim(),
            createdAt: new Date().toISOString(),
            endedAt: null,
            isActive: true
        };
        seasons.push(newSeason);
        SQT.Storage.saveSeasons(seasons);
        SQT.Storage.setActiveSeason(newSeason.id);

        // Port roster if requested (clone with new IDs)
        if (portRoster && oldRoster.length > 0) {
            var newRoster = [];
            for (var r = 0; r < oldRoster.length; r++) {
                newRoster.push({
                    id: SQT.Storage.uuid(),
                    number: oldRoster[r].number,
                    name: oldRoster[r].name
                });
            }
            SQT.Storage.saveRoster(newRoster, newSeason.id);
        }

        // Port plays if requested (clone with new IDs)
        if (portPlays && oldPlays.length > 0) {
            var newPlays = [];
            for (var p = 0; p < oldPlays.length; p++) {
                newPlays.push({
                    id: SQT.Storage.uuid(),
                    name: oldPlays[p].name,
                    color: oldPlays[p].color,
                    order: oldPlays[p].order,
                    isDefault: oldPlays[p].isDefault
                });
            }
            SQT.Storage.savePlays(newPlays, newSeason.id);
        }

        // Seed default plays (backfills any missing defaults)
        SQT.Storage.initDefaultPlays(newSeason.id);

        // Re-init roster and plays modules for the new season
        SQT.Roster.init();
        SQT.Plays.init();

        // Navigate to home with updated title and record
        this._clearSeasonView();
        this.showScreen('home');
        this._updateSeasonName();
        this._updateSeasonRecord();
        SQT.App.toast('Season created!');
    },

    // ---- Toast ----
    toast: function(msg) {
        var el = document.getElementById('toast');
        el.textContent = msg;
        el.classList.add('visible');
        clearTimeout(this._toastTimer);
        this._toastTimer = setTimeout(function() {
            el.classList.remove('visible');
        }, 2000);
    },

    _esc: function(str) {
        var div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }
};

// Quick-tap animation: adds .tapped class for 120ms on any button tap
(function() {
    var TAP_SELECTORS = '.menu-btn, .player-btn, .shot-btn, .result-btn, .grade-btn, .bottom-btn, .play-select-btn, .quarter-selector button, .btn, .seasons-corner-btn, .btn-sm';
    document.addEventListener('touchstart', function(e) {
        var btn = e.target.closest(TAP_SELECTORS);
        if (!btn) return;
        btn.classList.add('tapped');
    }, { passive: true });
    document.addEventListener('touchend', function(e) {
        var tapped = document.querySelectorAll('.tapped');
        for (var i = 0; i < tapped.length; i++) {
            (function(el) {
                setTimeout(function() { el.classList.remove('tapped'); }, 120);
            })(tapped[i]);
        }
    }, { passive: true });
})();

// Boot
document.addEventListener('DOMContentLoaded', function() {
    SQT.App.init();
});

window.SQT = SQT;
