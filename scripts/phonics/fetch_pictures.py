"""Download the Phonics Adventure picture set (Fluent Emoji, MIT) as WebP.

Every picture in the game comes from this one illustration family so that the
cards look the same size and style. The bitmaps of the family are only 256
pixels wide, too few for a card on a large screen, so the pictures are drawn
from its colour vector files, which Chromium (from the repository's own
Playwright) renders. Run from the repository root:
    python3 scripts/phonics/fetch_pictures.py          only pictures not there yet
    python3 scripts/phonics/fetch_pictures.py --all    every picture again
"""

import io
import json
import subprocess
import sys
import tempfile
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image

OUT = Path("src/tools/learn_to_read/pics")
TREE = (
    "https://api.github.com/repos/microsoft/fluentui-emoji/git/trees/main?recursive=1"
)
RAW = "https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/"
SIZE = 512

# Draws every SVG of a folder as a PNG with a clear background.
RENDER = """
const fs = require("fs");
const { chromium } = require("@playwright/test");
(async () => {
    const folder = process.argv[1];
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 768, height: 768 } });
    for (const file of fs.readdirSync(folder).filter((name) => name.endsWith(".svg"))) {
        const data = fs.readFileSync(`${folder}/${file}`).toString("base64");
        await page.setContent(`<body style="margin:0"><img style="display:block;width:704px;height:704px;margin:32px" src="data:image/svg+xml;base64,${data}">`);
        await page.evaluate(() => document.querySelector("img").decode());
        await page.screenshot({ path: `${folder}/${file.replace(".svg", ".png")}`, omitBackground: true });
    }
    await browser.close();
})();
"""

PICTURES = {
    "sun": "Sun",
    "apple": "Red apple",
    "tiger": "Tiger",
    "pig": "Pig",
    "insect": "Lady beetle",
    "nest": "Nest with eggs",
    "mouse": "Mouse",
    "dog": "Dog",
    "goat": "Goat",
    "octopus": "Octopus",
    "cat": "Cat",
    "kite": "Kite",
    "egg": "Egg",
    "umbrella": "Umbrella",
    "rabbit": "Rabbit",
    "horse": "Horse",
    "bear": "Bear",
    "fish": "Tropical fish",
    "lion": "Lion",
    "jellyfish": "Jellyfish",
    "violin": "Violin",
    "whale": "Spouting whale",
    "fox": "Fox",
    "yoyo": "Yo-yo",
    "zebra": "Zebra",
    "queen": "Princess",
    "ship": "Ship",
    "chick": "Baby chick",
    "thumb": "Thumbs up",
    "ring": "Ring",
    "bee": "Honeybee",
    "moon": "Crescent moon",
    "car": "Automobile",
    "boat": "Sailboat",
    "ant": "Ant",
    "pan": "Cooking",
    "pin": "Pushpin",
    "tin": "Canned food",
    "tap": "Potable water",
    "map": "World map",
    "man": "Man",
    "pot": "Pot of food",
    "nap": "Sleeping face",
    "cap": "Billed cap",
    "cup": "Cup with straw",
    "nut": "Chestnut",
    "net": "Goal net",
    "pen": "Pen",
    "mug": "Hot beverage",
    "rat": "Rat",
    "hat": "Top hat",
    "hen": "Chicken",
    "bed": "Bed",
    "bus": "Bus",
    "bug": "Bug",
    "fan": "Folding hand fan",
    "bat": "Bat",
    "frog": "Frog",
    "drum": "Drum",
    "tent": "Tent",
    "log": "Wood",
    "leg": "Leg",
    "jet": "Airplane",
    "van": "Minibus",
    "web": "Spider web",
    "lemon": "Lemon",
    "melon": "Melon",
    "box": "Package",
    "shell": "Spiral shell",
    "chips": "French fries",
    "bath": "Bathtub",
    "sock": "Socks",
    "duck": "Duck",
    "rock": "Rock",
    "tree": "Deciduous tree",
    "sheep": "Ewe",
    "feet": "Foot",
    "boot": "Hiking boot",
    "spoon": "Spoon",
    "star": "Star",
    "shark": "Shark",
    "coat": "Coat",
    "woman": "Woman",
    "grandma": "Old woman",
    "grandpa": "Old man",
    "llama": "Llama",
    "hedgehog": "Hedgehog",
    "donkey": "Donkey",
    "rose": "Rose",
    "nose": "Nose",
    "tomato": "Tomato",
    "note": "Musical note",
    "clock": "Alarm clock",
    "dolphin": "Dolphin",
    "ball": "Soccer ball",
    "jeans": "Jeans",
    "banana": "Banana",
    "bread": "Bread",
    "mouth": "Mouth",
    "cow": "Cow",
    "penguin": "Penguin",
    "sofa": "Couch and lamp",
    "salad": "Green salad",
    "cloud": "Cloud",
    "camel": "Camel",
    "panda": "Panda",
    "mushroom": "Mushroom",
    "tulip": "Tulip",
    "monkey": "Monkey",
    "goose": "Goose",
    "bird": "Bird",
    "cucumber": "Cucumber",
    "canoe": "Canoe",
    "bag": "Handbag",
    "shoe": "Running shoe",
    "book": "Closed book",
    "milk": "Glass of milk",
    "icecream": "Soft ice cream",
    "house": "House",
    "owl": "Owl",
    "letter": "Envelope",
    "fire": "Fire",
    "cheese": "Cheese wedge",
    "door": "Door",
    "hut": "Hut",
    "mosquito": "Mosquito",
    "spider": "Spider",
    "mirror": "Mirror",
    "pencil": "Pencil",
    "chair": "Chair",
    "taxi": "Taxi",
    "witch": "Woman mage",
    "unicorn": "Unicorn",
    "trex": "T-rex",
    "rainbow": "Rainbow",
    "rocket": "Rocket",
    "koala": "Koala",
    "turtle": "Turtle",
    "butterfly": "Butterfly",
    "flamingo": "Flamingo",
    "peacock": "Peacock",
    "parrot": "Parrot",
    "sloth": "Sloth",
    "teddy": "Teddy bear",
    "balloon": "Balloon",
    "cake": "Birthday cake",
    "crown": "Crown",
    "trophy": "Trophy",
    "gem": "Gem stone",
    "castle": "Castle",
    "polarbear": "Polar bear",
    "otter": "Otter",
    "hamster": "Hamster",
    "kangaroo": "Kangaroo",
    "giraffe": "Giraffe",
    "elephant": "Elephant",
    "dragon": "Dragon",
    "snail": "Snail",
    "openbook": "Open book",
    "party": "Party popper",
    "lock": "Locked",
    "sparkles": "Sparkles",
    "medal": "Sports medal",
    "seedling": "Seedling",
    "sunflower": "Sunflower",
    "blossom": "Blossom",
    "corn": "Ear of corn",
    "feather": "Feather",
    "grapes": "Grapes",
    "gift": "Wrapped gift",
}


def save_picture(drawing, target):
    """Centre the drawing on a square with the same small margin for every picture."""
    image = Image.open(io.BytesIO(drawing)).convert("RGBA")
    visible = image.getchannel("A").point(lambda alpha: 255 if alpha > 8 else 0)
    image = image.crop(visible.getbbox())
    side = int(max(image.size) * 1.08)
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.paste(image, ((side - image.width) // 2, (side - image.height) // 2))
    canvas.resize((SIZE, SIZE), Image.LANCZOS).save(
        target, "WEBP", quality=84, method=6
    )


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    wanted = {
        name: folder
        for name, folder in PICTURES.items()
        if "--all" in sys.argv or not (OUT / f"{name}.webp").exists()
    }
    if not wanted:
        return
    tree = json.load(urllib.request.urlopen(TREE))["tree"]
    paths = {}
    for item in tree:
        parts = item["path"].split("/")
        if item["path"].endswith(".svg") and "Color" in parts:
            # People have one folder per skin tone; the yellow default fits the set.
            if len(parts) == 4 or parts[2] == "Default":
                paths[parts[1]] = item["path"]
    missing = [folder for folder in wanted.values() if folder not in paths]
    with tempfile.TemporaryDirectory() as folder:
        work = Path(folder)
        for name, emoji in wanted.items():
            if emoji in paths:
                url = RAW + urllib.parse.quote(paths[emoji])
                (work / f"{name}.svg").write_bytes(urllib.request.urlopen(url).read())
        subprocess.run(["node", "-e", RENDER, str(work)], check=True)
        for drawing in sorted(work.glob("*.png")):
            target = OUT / f"{drawing.stem}.webp"
            save_picture(drawing.read_bytes(), target)
            print("saved", target)
    if missing:
        sys.exit(f"Missing Fluent assets: {missing}")


if __name__ == "__main__":
    main()
