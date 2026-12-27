// One state owner per running game. The UI and undo cache never enter command payloads.
const gameSession = HemiElection.createGame(() => captureUndoSnapshot());
const { simState, viewState, localState } = gameSession;
gameSession.commands.subscribe(() => noteStateTouched());

// Older extensions and inline handlers still resolve bare identifiers.
// These accessors hold no copies. Remove each name when its last consumer migrates.
(function connectLegacyScripts() {
    function expose(owner, names) {
        for (const name of names) {
            Object.defineProperty(window, name, {
                configurable: true,
                get() { return owner[name]; },
                set(value) { owner[name] = value; }
            });
        }
    }
    expose(simState, [
        'nationFlag', 'govType', 'president', 'pm', 'deputyPms',
        'cabinetMembers', 'collectiveChair', 'splitDissolutionHolders', 'constructiveNoConfidence', 'pmDirectElectionEnabled',
        'pmMajorityLocked', 'pmNominee', 'cabinetRoleLabels', 'vetoHolder', 'emergencyPowers',
        'independents', 'listMembers', 'ideologies', 'parties', 'coalitions',
        'bills', 'activeBillId', 'voteState', 'chamberLogos', 'chamberCenterMode',
        'chamberLeaders', 'manualSort', 'elecStore', 'elecRecords', 'elecLastResult',
        'elecLastResults', 'presElectionMode', 'presElectionChamberBasis', 'presElectionLastResult', 'pmElectionLastResult',
        'presElectionRecords', 'candidateUnions', 'districtGrid', 'districtNames', 'districtPopulation',
        'districtMembers', 'regions', 'districtRegionMap', 'regionVoteStore', 'regionTendency',
        'districtMapMode', 'districtSeatCounts', 'districtSvgTendency', 'tendencyData', 'constitution',
    ]);
    expose(viewState, [
        'extraPartiesCollapsed', 'activeBillTagFilter', 'canvasExportTarget', 'exportScale', 'menuMode',
        'partyUi', 'currentMainTab', 'currentSubTab', 'dataLang', 'lazyListDirty',
        'partyMergeIdeologyTouched', 'elecRunning', 'electionKind', 'selectedDistrictKey', 'districtChamber',
        'tendencySvgSyncAll', 'elecProbSyncAll', 'elecRecordKindFilter', 'seatMaps', 'lawBookQuery',
        'constitutionEditing',
    ]);
    expose(localState, [
        'dotCache', 'autosaveIntervalSec', 'activeSlotId', 'saveSlotsChecked', 'noOpenTab',
        'unsavedPlay', 'saveDirty', 'storageFull', 'saveSoonWaiting', 'pendingPresetId',
        'undoStack', 'pendingUndoSnapshot', 'undoBatchTimer',
    ]);
})();
