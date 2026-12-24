/** Production Phaser: no physics plugins, plus the optional 3D world objects. */
const Phaser = require("../node_modules/phaser/src/phaser-no-physics.js");
const world3d = require("../node_modules/phaser/src/gameobjects/world3d/index.js");

const { Factories, Creators, ...classes } = world3d;
Object.assign(Phaser.GameObjects, classes);
Object.assign(Phaser.GameObjects.Factories, Factories);
Object.assign(Phaser.GameObjects.Creators, Creators);

module.exports = Phaser;
