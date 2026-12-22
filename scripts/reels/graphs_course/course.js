"use strict";

/*
 * Which course is being rendered. The renderer lives in graphs_course but builds any
 * course folder laid out the same way (scripts/, sections/, reels/, pages.js and a
 * course.json with its title, output slug and full-video file name):
 *
 *   node scripts/reels/graphs_course/build.js 01 --course dp_course
 *
 * Without --course (or the COURSE environment variable) it is Graphs for LeetCode.
 */

const fs = require("fs");
const path = require("path");

const REELS = path.resolve(__dirname, "..");

function pick() {
    const args = process.argv, i = args.indexOf("--course");
    const name = i >= 0 ? args[i + 1] : process.env.COURSE || path.basename(__dirname);
    const dir = path.resolve(REELS, name);
    const file = path.join(dir, "course.json");
    if (!fs.existsSync(file)) throw new Error(`${file} not found: --course takes a folder in scripts/reels with a course.json`);
    const meta = JSON.parse(fs.readFileSync(file, "utf8"));
    return {
        dir, title: meta.title, brand: (meta.brand || meta.title).toUpperCase(), full: `${meta.full}.mp4`,
        OUT: path.join(REELS, "out", meta.slug), WORK: path.join(REELS, "frames", meta.slug)
    };
}

module.exports = pick();
