# Speaker script: mid-project progress, December 2026

The same text is in the speaker notes of each slide (PowerPoint: View → Notes, or Presenter View).
Target: about 11 minutes for slides 1 to 14. Slides 15 to 17 are backup for questions.
Times in brackets are a guide for a calm pace.

## Slide 1: Title (0:15)

Good morning. I'm Abubakar, and this is the mid-project progress report for my project work with Professor Ferro: a federated learning testbed on real edge boards. In about ten minutes I'll show what I have built and measured so far, and the plan for the rest of the project.

## Slide 2: Goal (0:45)

The project is about federated learning, or more precisely federated optimization. Federated means that each board keeps its own data private; the boards only exchange model vectors, and together they solve one shared problem.

The question is: how does this behave on real hardware when things go wrong, when nodes crash, links get worse or some nodes are slow? And how does the decentralized version, with no server, compare with the classic server-based one? Most federated learning results come from simulations in one process. On the right is what real boards add, and none of it shows up in a simulation.

## Slide 3: Three setups (0:50)

This slide is the key idea of the project. There are three ways to solve the same problem.

On the left is centralized optimization: one machine holds all the data and solves the problem directly. I use it only as the reference, to know the exact answer.

In the middle is server-based federated optimization, the star. The data stays on each node; a coordinator only receives a small vector from each node and combines them, just like the server in classic federated learning. So when I say coordinator, it is not centralized optimization: it never sees the data. This version is done and runs on the boards.

On the right is decentralized federated optimization: no server at all, each node talks only to its neighbours. That is where the project goes next, because it has no single point of failure.

## Slide 4: Where I am (0:30)

Here is the whole project on one line. Setup and communication are done. In phase two, federated optimization, the server-based version is done, including the first run on real boards; the next two steps move it to decentralized graphs. Phase three, the resilience experiments, is the main contribution, then a constrained problem and the write-up by mid-February.

At our meeting on the eleventh of December we agreed to focus on decentralized federated optimization and resilience, with engineering problems instead of deep-learning models.

## Slide 5: Testbed (0:40)

This is the testbed. The ODROID-H3+, an x86 board with four cores, plays the role of the server, or coordinator, in the server-based setup. It also shares internet with the other boards and is their time server; I'll come back to time on the next slide.

The clients are ODROID-N2Ls, ARM boards, connected through USB 2.0 Ethernet adapters, which limits them to about 300 megabits per second. Everything sits on its own subnet behind one gigabit switch. The laptop only controls the runs.

To bring up more boards I use Ansible: a tool that runs the same setup steps on every board over SSH from a single command, with nothing to install on the boards.

## Slide 6: Time (0:50)

Time needed more care than I expected, and there are two separate problems.

The first is the wall clock. The N2Ls have no clock battery, so after every power-off their date is wrong. Then HTTPS fails with “certificate not yet valid”, and even installing packages stops working. I fixed this with chrony, which is a standard Linux implementation of NTP, the network time protocol. The H3+ runs a chrony server for the testbed subnet, with “local stratum 10” so it keeps serving even if the lab internet is down. Each N2L is a chrony client of the H3+, and “makestep” lets it jump straight to the right time after boot instead of drifting slowly. I check it with chronyc sources and chronyc tracking, and Ansible now sets it up on every board.

The second problem is measurement. Even synced, the clocks only agree to between 0.1 and 1 millisecond, which is as large as a round trip. So I never subtract timestamps from two boards. Every duration starts and stops on the same board, timed with Python's perf_counter, a high-resolution monotonic timer that chrony's corrections cannot move.

## Slide 7: Repository structure (0:55)

A word on how the project is organised, because much of the reliability of the results comes from this.

On the left is the repository. The library code lives in src, one package per layer: comms for the gRPC layer, distopt for the optimization, and packages for federated learning, metrics and shared utilities. The experiments folder has one folder per phase, each with its scripts, config and a README that is the living document for that phase.

On the right are the principles. Code is kept apart from experiments. Nothing about the hardware is hardcoded. Every run writes its own folder, named after the time, the machine and the kind of run, with a meta file of settings and versions, so every number in this talk traces back to a run. Dependencies are locked, the same code runs on x86 and ARM, and the tests run on every push.

## Slide 8: Why gRPC (0:50)

Before the measurements, why gRPC?

gRPC is a remote procedure call framework from Google: one board calls a function on another board as if it were local. The messages are defined once in a .proto file, and the code is generated for Python on both x86 and ARM, so both sides always agree on the format. Messages travel as compact binary Protocol Buffers over HTTP/2.

The obvious alternative for IoT is MQTT. MQTT is publish–subscribe: every message goes through a broker. That is great for light, one-way sensor data. But for this project, the broker is an extra hop on every message and, more importantly, a hidden coordinator. If it fails, everything stops, and removing that single point of failure is exactly what phase three is about. gRPC instead lets every board be a server and call its neighbours directly, handles typed messages and large payloads, and is what the Flower federated learning framework uses as well.

## Slide 9: Phase 1: results (0:45)

Phase one measured what a gRPC message costs between the H3+ and the N2L, from one kilobyte to fifty megabytes. For big messages, gRPC gets 86 to 89 percent of the raw link measured with iperf3, so the software adds little; the USB adapter is the limit.

Small messages cost a fixed 1.7 milliseconds when the H3+ is the server, and 3.7 when an N2L is, so the CPU, not the network, sets that cost. A simple model, fixed cost plus size over bandwidth, fits every measurement within four percent.

The consequence: the model vectors we exchange are only 16 kilobytes, so the fixed cost dominates and the number of rounds decides how long a run takes.

## Slide 10: Phase 2: method (0:45)

Phase two needs a problem with a known exact answer. Professor Ferro gave me a weighted ridge regression on gene-expression data: 62 patients, 2000 genes. It has exactly one minimizer, which I compute directly, and every federated run is scored by its distance to it.

The rows are split across N clients, and each client keeps its rows private. The algorithm is consensus ADMM in its server-based form. Each round the coordinator sends the shared vector z to every client; each client solves a small local problem on its own data and sends back one vector; the coordinator combines them in a fixed order into the new z. That is the same pattern as a federated learning server and its clients, and each message is 16 kilobytes.

## Slide 11: Phase 2: simulation (0:45)

Before going on hardware I checked correctness in simulation. With one client, the federated code gives exactly the same numbers as the centralized reference, bit for bit. With two to six clients it reaches the exact optimum to about ten to the minus twelve, with the same number of rounds on the laptop, the H3+ and the N2L.

The chart shows the penalty rho against the rounds needed, on a log scale. The 0.8 from the original script is fine for one client, but with two or more it needs about twelve hundred rounds, while rho around three needs two to five hundred. Since rounds set the run time, this matters a lot.

## Slide 12: Step 2.2 on the boards (0:50)

This is new since our last meeting: the server-based federated ADMM now runs over gRPC on the real boards, with the coordinator on the H3+, first with one client on the N2L, then with two clients.

It is correct: every program is within 2.5 times ten to the minus twelve of the simulator and converges in exactly the same round. Not bit-identical, as expected, because x86 and ARM round slightly differently.

The chart splits each client's round into computing and exchanging plus waiting, each measured on its own board's clock. Computing is small everywhere. The H3+ client computes in 0.2 milliseconds and then waits almost four for the N2L, which arrives last in 298 of 300 rounds. That is the cost of the server's synchronous barrier, measured on real hardware.

## Slide 13: What comes next (0:55)

Here is the plan to February.

Next is step 2.3: a simulator for decentralized federated optimization, with no coordinator. I'll implement decentralized ADMM and compare it with gradient tracking on rings, grids, complete and random graphs. Step 2.4 makes it real: every board becomes both gRPC client and server and talks only to its neighbours.

January is for phase three, the resilience experiments: crash a node, cut a link, add delay or loss with Linux netem, use the slow N2Ls as stragglers, and change the topology mid-run, each on four topologies. Each time I measure whether it still converges, how close it gets, and how fast it recovers. My hypothesis: the star stops when its coordinator fails, while the graphs slow down but keep going. Then the constrained problem, and the write-up in February.

## Slide 14: Summary and path forward (0:45)

To sum up. The testbed works: boards talk gRPC at close to the raw link speed. The federated ADMM is validated: it reaches the exact optimum on x86 and ARM. It now runs on real boards and matches the simulation. And the main lesson is that the number of rounds and the slowest client, not the computation, set the cost, which is why decentralized graphs and resilience come next.

On the right is the path I propose. For the method, decentralized ADMM, because it is the natural graph version of the ADMM I have already validated, with gradient tracking as the baseline to compare against. Synchronous rounds first, so every run can still be checked exactly against the simulator; asynchronous rounds come in phase three. For the faults, I'd start with node crashes and stragglers, because they hit the star's single point of failure and the slow N2L I've already measured, then link loss and delay, and topology changes last. And for scope, resilience on the ridge problem is the core result, with the constrained problem as the extension once it arrives.

If that matches your priorities, it is the plan until February. All code, results and logs are in the repository. Thank you, I'm happy to take questions.

## Slide 15: Backup B1: rho table

(Backup for questions on the rho sweep.)

## Slide 16: Backup B2: board timings

(Backup for questions on compute time per board.)

## Slide 17: Backup B3: Phase 1 numbers

(Backup for questions on the Phase 1 measurements.)
