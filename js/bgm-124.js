/**
 * Game BGM Track Data: Cybernetic Shinkansen (サイバネティック・シンカンセン)
 * Exported by: J-Fusion & Train BGM Studio Ver.0.19
 * Settings: 124 BPM | Synth: ON | LEAD: MUTE | Loop: full (16 bars)
 *
 * [ブラウザゲームでの使い方]
 *   <script defer src="game-bgm-engine.js"></script>
 *   <script defer src="shinkansen_124_full_bgm.js"></script>
 *   <script>
 *     // ボタン押下後などのユーザー操作内で再生:
 *     const bgm = new window.GameBgmEngine.GameBgmPlayer({ track: window.GAME_BGM_TRACK });
 *     bgm.play();
 *   </script>
 */
(function (global) {
  'use strict';

  /* BEGIN_GAME_BGM_TRACK_JSON */
  const TRACK_DATA = {
  "format": "unison-bgm-track",
  "formatVersion": 1,
  "exportedBy": "J-Fusion & Train BGM Studio Ver.0.19",
  "exportedAt": "2026-12-01T14:59:45.412Z",
  "id": "shinkansen_124",
  "num": "01",
  "titleEn": "Cybernetic Shinkansen",
  "titleJa": "サイバネティック・シンカンセン",
  "genre": "高速プログレ・フュージョン",
  "keyLabel": "C Minor",
  "bpm": 124,
  "swing": 0,
  "volume": 1,
  "useSynth": true,
  "leadEnabled": false,
  "partsEnabled": {
    "lead": false,
    "bass": false,
    "chord": true,
    "arp": true,
    "drums": true
  },
  "delayEnabled": true,
  "leadVoiceId": "ewi",
  "leadVoiceLabel": "#2 EWI Breath Fusion",
  "loopMode": "full",
  "sectionMode": "AB",
  "sections": {
    "A": "A: 16分ユニゾンリフ",
    "B": "B: オーバードライブ・サビ"
  },
  "accentColor": "#22d3ee",
  "accentGlow": "rgba(34, 211, 238, 0.45)",
  "delayCfg": {
    "feedback": 0.24,
    "lpf": 3200,
    "wet": 0.16
  },
  "simplePresets": {
    "lead": {
      "wave": "sawtooth",
      "gain": 0.18,
      "attack": 0.008,
      "release": 0.18
    },
    "bass": {
      "wave": "triangle",
      "gain": 0.26,
      "attack": 0.005,
      "release": 0.1
    },
    "chord": {
      "wave": "triangle",
      "gain": 0.06,
      "attack": 0.008,
      "release": 0.16
    },
    "arp": {
      "wave": "square",
      "gain": 0.075,
      "attack": 0.003,
      "release": 0.1
    }
  },
  "synthPresets": {
    "lead": {
      "voices": 2,
      "wave": "sawtooth",
      "subOsc": {
        "enabled": true,
        "wave": "triangle",
        "gain": 0.42,
        "octave": -1
      },
      "detuneSpread": 5,
      "stereoSpread": 0.35,
      "gain": 0.27,
      "filter": {
        "stages": 2,
        "q": 2.1,
        "keyTrack": 1.35,
        "baseHz": 260,
        "velSensitivity": 1.5,
        "envAmount": 3200,
        "attack": 0.032,
        "decay": 0.28,
        "sustain": 0.62,
        "release": 0.32
      },
      "amp": {
        "attack": 0.028,
        "decay": 0.2,
        "sustain": 0.85,
        "release": 0.3
      }
    },
    "bass": {
      "voices": 4,
      "wave": "sawtooth",
      "subOsc": {
        "enabled": true,
        "wave": "sine",
        "gain": 0.7,
        "octave": -1
      },
      "detuneSpread": 9,
      "stereoSpread": 0.22,
      "gain": 0.27,
      "filter": {
        "stages": 2,
        "q": 2.2,
        "keyTrack": 0.95,
        "baseHz": 115,
        "velSensitivity": 1.35,
        "envAmount": 2700,
        "attack": 0.003,
        "decay": 0.12,
        "sustain": 0.2,
        "release": 0.1
      },
      "amp": {
        "attack": 0.003,
        "decay": 0.12,
        "sustain": 0.65,
        "release": 0.1
      }
    },
    "chord": {
      "voices": 4,
      "wave": "sawtooth",
      "subOsc": {
        "enabled": false
      },
      "detuneSpread": 18,
      "stereoSpread": 0.88,
      "gain": 0.09,
      "filter": {
        "stages": 2,
        "q": 1.5,
        "keyTrack": 1.1,
        "baseHz": 350,
        "velSensitivity": 1.25,
        "envAmount": 2900,
        "attack": 0.008,
        "decay": 0.18,
        "sustain": 0.26,
        "release": 0.22
      },
      "amp": {
        "attack": 0.006,
        "decay": 0.16,
        "sustain": 0.56,
        "release": 0.22
      }
    },
    "arp": {
      "voices": 3,
      "wave": "square",
      "subOsc": {
        "enabled": true,
        "wave": "sawtooth",
        "gain": 0.24,
        "octave": 1
      },
      "detuneSpread": 10,
      "stereoSpread": 0.92,
      "gain": 0.095,
      "filter": {
        "stages": 1,
        "q": 1.8,
        "keyTrack": 1.35,
        "baseHz": 650,
        "velSensitivity": 1.25,
        "envAmount": 3600,
        "attack": 0.002,
        "decay": 0.09,
        "sustain": 0.05,
        "release": 0.12
      },
      "amp": {
        "attack": 0.002,
        "decay": 0.08,
        "sustain": 0.1,
        "release": 0.12
      }
    }
  },
  "leadDurRatio": 0.9,
  "chords": [
    {
      "name": "Cm9",
      "root": 36,
      "notes": [
        62,
        63,
        67,
        70
      ]
    },
    {
      "name": "Cm9/Bb",
      "root": 34,
      "notes": [
        62,
        63,
        67,
        70
      ]
    },
    {
      "name": "AbMaj7",
      "root": 44,
      "notes": [
        63,
        67,
        68,
        72
      ]
    },
    {
      "name": "G7alt",
      "root": 43,
      "notes": [
        63,
        65,
        68,
        71
      ]
    },
    {
      "name": "Cm9",
      "root": 36,
      "notes": [
        62,
        63,
        67,
        70
      ]
    },
    {
      "name": "Fm9",
      "root": 41,
      "notes": [
        63,
        65,
        67,
        72
      ]
    },
    {
      "name": "Dm7b5",
      "root": 38,
      "notes": [
        60,
        62,
        65,
        68
      ]
    },
    {
      "name": "G7sus4",
      "root": 43,
      "notes": [
        60,
        62,
        65,
        67
      ]
    },
    {
      "name": "AbMaj9",
      "root": 44,
      "notes": [
        63,
        67,
        70,
        72
      ]
    },
    {
      "name": "Bb/Ab",
      "root": 44,
      "notes": [
        62,
        65,
        70,
        74
      ]
    },
    {
      "name": "Gm7",
      "root": 43,
      "notes": [
        62,
        65,
        67,
        70
      ]
    },
    {
      "name": "Cm9",
      "root": 36,
      "notes": [
        62,
        63,
        67,
        70
      ]
    },
    {
      "name": "Fm9",
      "root": 41,
      "notes": [
        63,
        67,
        68,
        72
      ]
    },
    {
      "name": "Gm7",
      "root": 43,
      "notes": [
        62,
        65,
        67,
        70
      ]
    },
    {
      "name": "AbMaj9",
      "root": 44,
      "notes": [
        63,
        67,
        70,
        72
      ]
    },
    {
      "name": "G7#9",
      "root": 43,
      "notes": [
        63,
        65,
        71,
        74
      ]
    }
  ],
  "melody": [
    [
      0,
      72,
      2,
      0.96
    ],
    [
      2,
      74,
      1,
      0.88
    ],
    [
      3,
      75,
      3,
      0.94
    ],
    [
      6,
      79,
      2,
      0.96
    ],
    [
      8,
      82,
      2,
      0.94
    ],
    [
      10,
      79,
      2,
      0.88
    ],
    [
      12,
      75,
      2,
      0.9
    ],
    [
      14,
      74,
      2,
      0.86
    ],
    [
      16,
      72,
      2,
      0.94
    ],
    [
      18,
      75,
      2,
      0.9
    ],
    [
      20,
      79,
      2,
      0.94
    ],
    [
      22,
      84,
      3,
      0.98
    ],
    [
      25,
      82,
      1,
      0.86
    ],
    [
      26,
      79,
      2,
      0.9
    ],
    [
      28,
      77,
      2,
      0.88
    ],
    [
      30,
      75,
      2,
      0.86
    ],
    [
      32,
      80,
      3,
      0.96
    ],
    [
      35,
      79,
      3,
      0.92
    ],
    [
      38,
      75,
      2,
      0.88
    ],
    [
      40,
      79,
      2,
      0.92
    ],
    [
      42,
      84,
      3,
      0.96
    ],
    [
      45,
      82,
      3,
      0.9
    ],
    [
      48,
      83,
      2,
      0.98
    ],
    [
      50,
      80,
      2,
      0.92
    ],
    [
      52,
      79,
      2,
      0.92
    ],
    [
      54,
      77,
      2,
      0.9
    ],
    [
      56,
      75,
      2,
      0.9
    ],
    [
      58,
      74,
      2,
      0.88
    ],
    [
      60,
      71,
      4,
      0.94
    ],
    [
      64,
      72,
      2,
      0.96
    ],
    [
      66,
      74,
      1,
      0.88
    ],
    [
      67,
      75,
      3,
      0.94
    ],
    [
      70,
      79,
      2,
      0.96
    ],
    [
      72,
      84,
      2,
      0.98
    ],
    [
      74,
      86,
      2,
      0.96
    ],
    [
      76,
      87,
      4,
      1
    ],
    [
      80,
      84,
      2,
      0.94
    ],
    [
      82,
      82,
      2,
      0.9
    ],
    [
      84,
      80,
      2,
      0.92
    ],
    [
      86,
      79,
      4,
      0.94
    ],
    [
      90,
      77,
      2,
      0.88
    ],
    [
      92,
      80,
      4,
      0.92
    ],
    [
      96,
      80,
      3,
      0.94
    ],
    [
      99,
      79,
      3,
      0.9
    ],
    [
      102,
      77,
      2,
      0.88
    ],
    [
      104,
      74,
      4,
      0.9
    ],
    [
      108,
      77,
      2,
      0.9
    ],
    [
      110,
      79,
      2,
      0.92
    ],
    [
      112,
      79,
      2,
      0.92
    ],
    [
      114,
      80,
      2,
      0.92
    ],
    [
      116,
      82,
      2,
      0.94
    ],
    [
      118,
      84,
      2,
      0.96
    ],
    [
      120,
      86,
      2,
      0.98
    ],
    [
      122,
      87,
      2,
      0.98
    ],
    [
      124,
      89,
      4,
      1
    ],
    [
      128,
      91,
      4,
      1
    ],
    [
      132,
      89,
      2,
      0.94
    ],
    [
      134,
      87,
      2,
      0.92
    ],
    [
      136,
      86,
      4,
      0.94
    ],
    [
      140,
      84,
      4,
      0.92
    ],
    [
      144,
      86,
      3,
      0.96
    ],
    [
      147,
      89,
      3,
      0.98
    ],
    [
      150,
      87,
      2,
      0.92
    ],
    [
      152,
      86,
      4,
      0.94
    ],
    [
      156,
      82,
      4,
      0.9
    ],
    [
      160,
      84,
      3,
      0.96
    ],
    [
      163,
      86,
      3,
      0.98
    ],
    [
      166,
      89,
      4,
      1
    ],
    [
      170,
      87,
      2,
      0.92
    ],
    [
      172,
      86,
      2,
      0.92
    ],
    [
      174,
      82,
      2,
      0.9
    ],
    [
      176,
      84,
      4,
      0.98
    ],
    [
      180,
      82,
      2,
      0.9
    ],
    [
      182,
      79,
      2,
      0.9
    ],
    [
      184,
      84,
      2,
      0.94
    ],
    [
      186,
      86,
      2,
      0.96
    ],
    [
      188,
      87,
      4,
      0.98
    ],
    [
      192,
      89,
      3,
      0.98
    ],
    [
      195,
      87,
      3,
      0.94
    ],
    [
      198,
      84,
      2,
      0.92
    ],
    [
      200,
      82,
      2,
      0.9
    ],
    [
      202,
      80,
      2,
      0.9
    ],
    [
      204,
      79,
      4,
      0.92
    ],
    [
      208,
      82,
      3,
      0.94
    ],
    [
      211,
      84,
      3,
      0.96
    ],
    [
      214,
      86,
      4,
      0.98
    ],
    [
      218,
      84,
      2,
      0.92
    ],
    [
      220,
      82,
      4,
      0.92
    ],
    [
      224,
      84,
      2,
      0.94
    ],
    [
      226,
      86,
      2,
      0.96
    ],
    [
      228,
      87,
      2,
      0.98
    ],
    [
      230,
      91,
      4,
      1
    ],
    [
      234,
      89,
      2,
      0.94
    ],
    [
      236,
      87,
      4,
      0.96
    ],
    [
      240,
      86,
      2,
      0.96
    ],
    [
      242,
      83,
      2,
      0.94
    ],
    [
      244,
      82,
      2,
      0.94
    ],
    [
      246,
      79,
      2,
      0.92
    ],
    [
      248,
      77,
      2,
      0.9
    ],
    [
      250,
      75,
      2,
      0.9
    ],
    [
      252,
      74,
      2,
      0.92
    ],
    [
      254,
      71,
      2,
      0.94
    ]
  ],
  "backing": {
    "bass": {
      "mode": "prog",
      "offsets": [
        0,
        0,
        12,
        0,
        0,
        7,
        12,
        0,
        0,
        0,
        12,
        0,
        7,
        10,
        12,
        7
      ]
    },
    "chord": {
      "hitsA": [
        {
          "s": 0,
          "dur": 1.6,
          "vel": 0.8
        },
        {
          "s": 6,
          "dur": 1.6,
          "vel": 0.76
        },
        {
          "s": 12,
          "dur": 1.8,
          "vel": 0.78
        }
      ],
      "hitsB": [
        {
          "s": 0,
          "dur": 2.5,
          "vel": 0.84
        },
        {
          "s": 3,
          "dur": 2,
          "vel": 0.78
        },
        {
          "s": 6,
          "dur": 2.2,
          "vel": 0.82
        },
        {
          "s": 10,
          "dur": 2,
          "vel": 0.76
        },
        {
          "s": 12,
          "dur": 2.8,
          "vel": 0.84
        }
      ]
    },
    "arp": {
      "mode": "ordered",
      "order": [
        0,
        1,
        2,
        3,
        2,
        1,
        3,
        2
      ],
      "octMode": "mod4_3",
      "velMain": 0.66,
      "velSub": 0.44,
      "durSteps": 0.65
    },
    "drums": "prog"
  }
};
  /* END_GAME_BGM_TRACK_JSON */

  global.GAME_BGM_TRACK = TRACK_DATA;
  global.GAME_BGM_TRACKS = global.GAME_BGM_TRACKS || {};
  global.GAME_BGM_TRACKS[TRACK_DATA.id] = TRACK_DATA;
})(window);
