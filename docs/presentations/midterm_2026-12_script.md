# Speaker script: mid-project progress, December 2026

The same text is in the speaker notes of each slide (PowerPoint: View → Notes, or Presenter View).
Target: about 10 minutes for slides 1 to 12. Slides 13 to 15 are backup for questions.
Times in brackets are a guide for a calm pace.

## Slide 1: Title (0:20)

Good morning. I'm Abubakar, and this is the mid-project progress report for my project work with Professor Ferro. In about ten minutes I'll show what I have built and measured so far, what I learned from it, and the plan for the rest of the project.

## Slide 2: Goal (0:50)

The project is a testbed: a small network of real edge boards on which I run distributed optimization and measure how it behaves.

The question behind it is this: how does graph-based optimization, where nodes only talk to their neighbours, behave on real hardware when things go wrong, when nodes crash, links get worse, or some nodes are slow? And how does that compare with the classic star, where one coordinator collects everything?

On the left is what the theory usually assumes: everything works, everyone is equally fast, and experiments run in one process. On the right is what real boards add, and you'll see each of these in my measurements. None of it shows up in a simulation, so it has to be measured on hardware.

## Slide 3: Where I am (0:40)

Here is the whole project on one line.

Phase zero, setting up the repository and the boards, and phase one, measuring communication, are done. In phase two, distributed optimization, the first three steps are done, including the first run on real boards last week. The two remaining steps move it from a star to general graphs. Phase three, the resilience experiments, is the main contribution; phase four applies everything to a constrained problem; and phase five is the write-up by mid-February.

The direction comes from our meeting on the eleventh of December: graph-based, focused on resilience, on engineering problems rather than deep learning.

## Slide 4: Testbed (0:50)

This is the testbed as it runs today.

The coordinator is an ODROID-H3+, an x86 board with four cores. Besides running the coordinator, it gives the other boards internet access through NAT, and it is their time server, because the ARM boards have no clock battery.

All boards sit on their own subnet behind one gigabit switch. The ARM boards are ODROID-N2Ls. They connect through a USB 2.0 Ethernet adapter, because USB 3.0 adapters are reported as unreliable on that board, and that limits them to about 300 megabits per second. The laptop only controls the runs: its port is 100 megabits, so it never takes part in measurements.

On the right is the raw baseline: half a millisecond round trip, about 300 megabits each way. The test suite passes on both architectures, and an Ansible playbook brings up the remaining boards with one command.

## Slide 5: Repository structure (1:10)

Before the results, a word on how the project is organised, because a lot of the reliability of the results comes from this.

On the left is the repository. The library code lives in src, with one package per layer: comms for the gRPC layer of phase one, distopt for the optimization of phase two, and packages for metrics and shared utilities. The experiments folder has one folder per phase, each with its own scripts, config file and a README that is the living document for that phase: plan, results and decisions.

On the right are the principles behind it. Reusable code is kept apart from experiment scripts. Nothing about the hardware is hardcoded: boards, addresses and parameters come from YAML configs. Every run writes its own folder named after the time, the machine and the kind of run, with a meta file that records the settings and software versions, so any number in this talk can be traced back to the run that produced it. Dependencies are locked, the same Docker image builds for x86 and ARM, Ansible provisions the boards, and the tests run on every push. And the docs folder holds the plan, a dated engineering log, the setup guide and the tracker.

## Slide 6: Phase 1: communication (1:00)

Phase one asked: what does it cost to send a message from one board to another?

I wrote a small gRPC service with echo, upload and download calls, and sent messages from one kilobyte to fifty megabytes between the H3+ and the N2L. The grey bars are the raw network from iperf3; the blue bars are gRPC with a fifty-megabyte message. gRPC gets 86 to 89 percent of the raw link, so for big messages the software adds little; the USB adapter is the limit.

Small messages behave differently. A one-kilobyte call costs about 1.7 milliseconds when the H3+ is the server, and 3.7 when an N2L is the server, so it is the CPU, not the network. A simple model, a fixed cost plus size over bandwidth, predicts every measurement within four percent.

The consequence for the rest of the project: the vectors we exchange in optimization are only 16 kilobytes, so the fixed cost dominates and the number of rounds decides how long a run takes.

## Slide 7: Phase 2: method (1:00)

Phase two needs a problem where we know the exact answer, so that every distributed run can be checked. Professor Ferro gave me a weighted ridge regression on the colon-cancer gene-expression data: 62 patients and 2000 genes. Because every weight is positive it has exactly one minimizer, which I compute directly from a closed form. Every distributed run is scored by its distance to it.

To distribute it, I split the rows across N nodes, and each node keeps its rows private. The algorithm is consensus ADMM in the star form from Boyd's monograph. Each round, the coordinator sends the consensus vector z to every node; each node solves a small local problem and sends back one vector, w-i; the coordinator adds them in a fixed order and computes the new z. Both messages are 16 kilobytes.

With the Woodbury identity, a node solves a system the size of its own rows instead of 2000 by 2000, which is about forty times faster.

## Slide 8: Phase 2: simulation (1:00)

Before going on hardware I checked correctness in simulation. With one node, the distributed code gives exactly the same numbers as the centralized reference, bit for bit. With two to six nodes it reaches the exact optimum with an error of about two times ten to the minus twelve, and the number of rounds is identical on the laptop, the H3+ and the N2L.

The chart shows the parameter that matters most, the penalty rho. Horizontally is rho, vertically the rounds needed to reach ten to the minus eight, on a log scale. For one node, the 0.8 from the original script is near the best. But with two or more nodes it needs about twelve hundred rounds, while rho around three needs two to five hundred. The curve is U-shaped: too small and the nodes take long to agree, too large and each round makes little progress. Since rounds set the run time, this choice matters more than faster computation.

## Slide 9: Step 2.2 on the boards (1:00)

This is new since our last meeting: the star ADMM now runs over gRPC on the real boards. The coordinator is on the H3+; I ran one worker on the N2L, then two workers, one on the N2L and one on the H3+.

First, correctness: every program's iterates are within 2.5 times ten to the minus twelve of the simulator, and it converges in exactly the same round. It is not bit-identical, and that is expected, because x86 and ARM round floating point slightly differently.

Second, the chart: for each worker, time per round split into computing, in dark blue, and exchanging and waiting, in grey. Computing is a small part everywhere. And look at the H3+ worker: it computes in 0.2 milliseconds and then waits almost four for the N2L, which arrives last in 298 of 300 rounds. That is the synchronous barrier of the star, measured for the first time on real hardware.

## Slide 10: Lessons (0:40)

Three lessons from all this.

One: communication is about ninety percent of a round, so the number of rounds, not the computation, sets the cost.

Two: in a synchronous star, every round waits for the slowest node, and if the coordinator fails, everything stops. That is exactly the motivation for going decentralized and studying resilience.

Three: exact comparisons need rules. I sum in a fixed order and use double precision everywhere, and I only require bit-identical results on a single machine, because different processors round differently.

## Slide 11: What comes next (1:10)

Here is the plan from now to February.

Next is step 2.3: a decentralized simulator with no coordinator. I'll implement decentralized ADMM and compare it with gradient tracking on rings, grids, complete and random graphs. Then 2.4 turns it into a real peer-to-peer program, where every board is both client and server and only talks to its neighbours, deployed on all boards with Ansible.

January, which is lighter because of exams, is for phase three, the resilience experiments. On the right is the design: five kinds of fault, crashing a node, cutting a link, adding delay or loss with Linux netem, using the slow N2Ls as stragglers, and changing the topology mid-run, each on four topologies. Every time I measure whether it still converges, how close it gets, and how fast it recovers.

My hypothesis is that the star stops when its coordinator fails, while graphs slow down but keep going. Phase four applies the same machinery to the constrained problem, and the first half of February is the write-up.

## Slide 12: Summary and questions (0:40)

To sum up. The testbed works: boards talk gRPC at close to the raw link speed, and a small message costs about 1.7 milliseconds. The distributed ADMM is validated: it reaches the exact optimum and behaves the same on x86 and ARM. And it now runs on the real boards, matching the simulation, with the straggler effect measured.

On the right are four decisions where your input would help: which decentralized algorithm, whether synchronous rounds are fine to start with, which failures matter most, and the details of the constrained problem.

All code, results and logs are in the repository. Thank you, I'm happy to take questions.

## Slide 13: Backup B1: rho table

(Backup for questions on the rho sweep.)

## Slide 14: Backup B2: board timings

(Backup for questions on compute time per board.)

## Slide 15: Backup B3: Phase 1 numbers

(Backup for questions on the Phase 1 measurements.)
