"""AssetFlow sound tags: what you can hear in an audio file (YAMNet: 521 everyday sounds like Explosion, Whoosh, Piano, Crowd,
Gunshot, Laughter), so searching "explosion" or "piano" finds a file even when its name doesn't say so.
Runs in the same WSL Python as the music analysis (essentia-tensorflow), quietly in the background.

stdin : one line per file:  S<TAB>path  (sound effect: the first 15 s)   or   M<TAB>path  (music: 30 s from the middle part)
stdout: {"path": ..., "sounds": [[label, score], ...]}   or   {"path": ..., "error": "..."}   one JSON line per file
        {"ev": "ready"} once the model is loaded;  {"ev": "fatal", "error": "..."} if the model can't be had (then it exits)
"""
import sys, os, json, time, urllib.request
NAMES = "Speech|Child speech, kid speaking|Conversation|Narration, monologue|Babbling|Speech synthesizer|Shout|Bellow|Whoop|Yell|Children shouting|Screaming|Whispering|Laughter|Baby laughter|Giggle|Snicker|Belly laugh|Chuckle, chortle|Crying, sobbing|Baby cry, infant cry|Whimper|Wail, moan|Sigh|Singing|Choir|Yodeling|Chant|Mantra|Child singing|Synthetic singing|Rapping|Humming|Groan|Grunt|Whistling|Breathing|Wheeze|Snoring|Gasp|Pant|Snort|Cough|Throat clearing|Sneeze|Sniff|Run|Shuffle|Walk, footsteps|Chewing, mastication|Biting|Gargling|Stomach rumble|Burping, eructation|Hiccup|Fart|Hands|Finger snapping|Clapping|Heart sounds, heartbeat|Heart murmur|Cheering|Applause|Chatter|Crowd|Hubbub, speech noise, speech babble|Children playing|Animal|Domestic animals, pets|Dog|Bark|Yip|Howl|Bow-wow|Growling|Whimper (dog)|Cat|Purr|Meow|Hiss|Caterwaul|Livestock, farm animals, working animals|Horse|Clip-clop|Neigh, whinny|Cattle, bovinae|Moo|Cowbell|Pig|Oink|Goat|Bleat|Sheep|Fowl|Chicken, rooster|Cluck|Crowing, cock-a-doodle-doo|Turkey|Gobble|Duck|Quack|Goose|Honk|Wild animals|Roaring cats (lions, tigers)|Roar|Bird|Bird vocalization, bird call, bird song|Chirp, tweet|Squawk|Pigeon, dove|Coo|Crow|Caw|Owl|Hoot|Bird flight, flapping wings|Canidae, dogs, wolves|Rodents, rats, mice|Mouse|Patter|Insect|Cricket|Mosquito|Fly, housefly|Buzz|Bee, wasp, etc.|Frog|Croak|Snake|Rattle|Whale vocalization|Music|Musical instrument|Plucked string instrument|Guitar|Electric guitar|Bass guitar|Acoustic guitar|Steel guitar, slide guitar|Tapping (guitar technique)|Strum|Banjo|Sitar|Mandolin|Zither|Ukulele|Keyboard (musical)|Piano|Electric piano|Organ|Electronic organ|Hammond organ|Synthesizer|Sampler|Harpsichord|Percussion|Drum kit|Drum machine|Drum|Snare drum|Rimshot|Drum roll|Bass drum|Timpani|Tabla|Cymbal|Hi-hat|Wood block|Tambourine|Rattle (instrument)|Maraca|Gong|Tubular bells|Mallet percussion|Marimba, xylophone|Glockenspiel|Vibraphone|Steelpan|Orchestra|Brass instrument|French horn|Trumpet|Trombone|Bowed string instrument|String section|Violin, fiddle|Pizzicato|Cello|Double bass|Wind instrument, woodwind instrument|Flute|Saxophone|Clarinet|Harp|Bell|Church bell|Jingle bell|Bicycle bell|Tuning fork|Chime|Wind chime|Change ringing (campanology)|Harmonica|Accordion|Bagpipes|Didgeridoo|Shofar|Theremin|Singing bowl|Scratching (performance technique)|Pop music|Hip hop music|Beatboxing|Rock music|Heavy metal|Punk rock|Grunge|Progressive rock|Rock and roll|Psychedelic rock|Rhythm and blues|Soul music|Reggae|Country|Swing music|Bluegrass|Funk|Folk music|Middle Eastern music|Jazz|Disco|Classical music|Opera|Electronic music|House music|Techno|Dubstep|Drum and bass|Electronica|Electronic dance music|Ambient music|Trance music|Music of Latin America|Salsa music|Flamenco|Blues|Music for children|New-age music|Vocal music|A capella|Music of Africa|Afrobeat|Christian music|Gospel music|Music of Asia|Carnatic music|Music of Bollywood|Ska|Traditional music|Independent music|Song|Background music|Theme music|Jingle (music)|Soundtrack music|Lullaby|Video game music|Christmas music|Dance music|Wedding music|Happy music|Sad music|Tender music|Exciting music|Angry music|Scary music|Wind|Rustling leaves|Wind noise (microphone)|Thunderstorm|Thunder|Water|Rain|Raindrop|Rain on surface|Stream|Waterfall|Ocean|Waves, surf|Steam|Gurgling|Fire|Crackle|Vehicle|Boat, Water vehicle|Sailboat, sailing ship|Rowboat, canoe, kayak|Motorboat, speedboat|Ship|Motor vehicle (road)|Car|Vehicle horn, car horn, honking|Toot|Car alarm|Power windows, electric windows|Skidding|Tire squeal|Car passing by|Race car, auto racing|Truck|Air brake|Air horn, truck horn|Reversing beeps|Ice cream truck, ice cream van|Bus|Emergency vehicle|Police car (siren)|Ambulance (siren)|Fire engine, fire truck (siren)|Motorcycle|Traffic noise, roadway noise|Rail transport|Train|Train whistle|Train horn|Railroad car, train wagon|Train wheels squealing|Subway, metro, underground|Aircraft|Aircraft engine|Jet engine|Propeller, airscrew|Helicopter|Fixed-wing aircraft, airplane|Bicycle|Skateboard|Engine|Light engine (high frequency)|Dental drill, dentist's drill|Lawn mower|Chainsaw|Medium engine (mid frequency)|Heavy engine (low frequency)|Engine knocking|Engine starting|Idling|Accelerating, revving, vroom|Door|Doorbell|Ding-dong|Sliding door|Slam|Knock|Tap|Squeak|Cupboard open or close|Drawer open or close|Dishes, pots, and pans|Cutlery, silverware|Chopping (food)|Frying (food)|Microwave oven|Blender|Water tap, faucet|Sink (filling or washing)|Bathtub (filling or washing)|Hair dryer|Toilet flush|Toothbrush|Electric toothbrush|Vacuum cleaner|Zipper (clothing)|Keys jangling|Coin (dropping)|Scissors|Electric shaver, electric razor|Shuffling cards|Typing|Typewriter|Computer keyboard|Writing|Alarm|Telephone|Telephone bell ringing|Ringtone|Telephone dialing, DTMF|Dial tone|Busy signal|Alarm clock|Siren|Civil defense siren|Buzzer|Smoke detector, smoke alarm|Fire alarm|Foghorn|Whistle|Steam whistle|Mechanisms|Ratchet, pawl|Clock|Tick|Tick-tock|Gears|Pulleys|Sewing machine|Mechanical fan|Air conditioning|Cash register|Printer|Camera|Single-lens reflex camera|Tools|Hammer|Jackhammer|Sawing|Filing (rasp)|Sanding|Power tool|Drill|Explosion|Gunshot, gunfire|Machine gun|Fusillade|Artillery fire|Cap gun|Fireworks|Firecracker|Burst, pop|Eruption|Boom|Wood|Chop|Splinter|Crack|Glass|Chink, clink|Shatter|Liquid|Splash, splatter|Slosh|Squish|Drip|Pour|Trickle, dribble|Gush|Fill (with liquid)|Spray|Pump (liquid)|Stir|Boiling|Sonar|Arrow|Whoosh, swoosh, swish|Thump, thud|Thunk|Electronic tuner|Effects unit|Chorus effect|Basketball bounce|Bang|Slap, smack|Whack, thwack|Smash, crash|Breaking|Bouncing|Whip|Flap|Scratch|Scrape|Rub|Roll|Crushing|Crumpling, crinkling|Tearing|Beep, bleep|Ping|Ding|Clang|Squeal|Creak|Rustle|Whir|Clatter|Sizzle|Clicking|Clickety-clack|Rumble|Plop|Jingle, tinkle|Hum|Zing|Boing|Crunch|Silence|Sine wave|Harmonic|Chirp tone|Sound effect|Pulse|Inside, small room|Inside, large room or hall|Inside, public space|Outside, urban or manmade|Outside, rural or natural|Reverberation|Echo|Noise|Environmental noise|Static|Mains hum|Distortion|Sidetone|Cacophony|White noise|Pink noise|Throbbing|Vibration|Television|Radio|Field recording".split("|")
URLS = ["https://essentia.upf.edu/models/audio-event-recognition/yamnet/audioset-yamnet-1.pb",
        "https://essentia.upf.edu/models/feature-extractors/yamnet/audioset-yamnet-1.pb",
        "https://essentia.upf.edu/models/classifiers/yamnet/audioset-yamnet-1.pb"]
SKIP = {"Silence", "Music", "Sound effect", "Inside, small room", "Inside, large room or hall", "Inside, public space",
        "Outside, urban or manmade", "Outside, rural or natural", "Static", "Hum", "Noise", "White noise", "Pink noise"}

def say(**k): sys.stdout.write(json.dumps(k) + "\n"); sys.stdout.flush()

def get_model(d):
    f = os.path.join(d, "audioset-yamnet-1.pb")
    if os.path.exists(f) and os.path.getsize(f) > 100000: return f
    os.makedirs(d, exist_ok=True); err = ""
    for u in URLS:
        try:
            tmp = f + ".tmp"
            with urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "AssetFlow/1.0"}), timeout=60) as r, open(tmp, "wb") as o:
                while True:
                    b = r.read(1 << 16)
                    if not b: break
                    o.write(b)
            if os.path.getsize(tmp) > 100000: os.replace(tmp, f); return f
            err = "file too small from " + u
        except Exception as e: err = "%s (%s)" % (e, u)
    raise RuntimeError("Couldn't download the sound model: " + err)

def make(es, pb):
    errs = []
    for kw in ({"input": "melspectrogram", "output": "activations"}, {"output": "activations"}, {}):
        try: return es.TensorflowPredictVGGish(graphFilename=pb, **kw)
        except Exception as e: errs.append(str(e)[:120])
    raise RuntimeError("Couldn't load the sound model: " + " / ".join(errs))

def load(es, np, p, kind):
    wins = [(0.0, 15.0)] if kind == "S" else [(40.0, 70.0), (0.0, 30.0)]
    a = None
    for s, e in wins:
        try: a = es.EasyLoader(filename=p, sampleRate=16000, startTime=s, endTime=e, replayGain=0)()
        except Exception: a = None
        if a is not None and len(a) >= 16000: break
    if a is None or len(a) < 1600:
        a = es.MonoLoader(filename=p, sampleRate=16000)()
        a = a[:16000 * 15]
    if len(a) < 16000: a = np.concatenate([a, np.zeros(16000 - len(a), dtype=np.float32)])   # very short sounds: pad to 1 s so the model has a whole frame
    return a.astype(np.float32)

def tags(np, act, kind):
    A = np.asarray(act, dtype=np.float32)
    if A.ndim == 1: A = A[None, :]
    if A.shape[-1] != len(NAMES): raise RuntimeError("unexpected model output %s" % (A.shape,))
    score = A.max(0) if kind == "S" else A.mean(0)      # a short bang counts in a sound effect; in a song only what goes on throughout
    floor = 0.2 if kind == "S" else 0.1
    out = []
    for i in np.argsort(-score)[:12]:
        n = NAMES[int(i)]
        if n in SKIP or score[i] < floor: continue
        out.append([n, round(float(score[i]), 3)])
        if len(out) >= 5: break
    return out

def main():
    md = "/root/af_models"
    if "--models" in sys.argv: md = sys.argv[sys.argv.index("--models") + 1]
    try:
        os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "3")
        import numpy as np, essentia
        try: essentia.log.warningActive = False; essentia.log.infoActive = False
        except Exception: pass
        import essentia.standard as es
        model = make(es, get_model(md))
    except Exception as e:
        say(ev="fatal", error=str(e)[:400]); return 2
    say(ev="ready")
    for line in sys.stdin:
        line = line.rstrip("\r\n")
        if not line: continue
        kind, _, p = line.partition("\t")
        if not p: kind, p = "S", line
        t0 = time.time()
        try:
            a = load(es, np, p, kind)
            say(path=p, sounds=tags(np, model(a), kind), ms=int((time.time() - t0) * 1000))
        except Exception as e:
            say(path=p, error=str(e)[:200])
    return 0

if __name__ == "__main__":
    sys.exit(main() or 0)
