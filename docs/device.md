# What the USB connection tells us about the LH40

The project started with an EVO LH40 connected to a Windows 11 ARM64 PC. Windows displayed the product string `LH 80 - Laser Helmet BL4` and USB IDs `0403:6015`. The manufacturer’s model name on the helmet, the bridge’s USB descriptor and the text inside the archived firmware are three independent observations. This distinction matters when comparing one device to an archived image.

## USB and charging

The USB IDs match FTDI’s FT-X bridge family. Windows initially reported driver error Code 28. Once the converter and serial-port drivers were associated, the device appeared as a healthy virtual COM port. HUG enumerates serial ports and examines the replies. [USB setup and FTDI driver downloads](usb-setup.md) · [HUG Java analysis](java.md)

On the first successful COM7 connection, the laptop requested the Board Test menu (`?`), read the EEPROM parameters (`D`) and closed the port. When the laptop reopened COM7 with the cable still connected, Board Test remained accessible without a second login. [COM7 observations](usb-clock-details.md#what-the-com7-sessions-showed)

The helmet reported application revision 126 and bootloader revision 6, matching the spoken “126.6.” The archived HEX also identifies itself as revision 126. The menu offered no program flash export, so we could not compare the original installed application with the archive byte for byte. [Live verification](verification.md#live-evo-lh40-tests) · [Readback limits](verification.md#backup-and-recovery)

Using the same data-capable cable, the owner initially observed charging on a wall adapter and no apparent charging on the PC. In a later laptop session, the same helmet faded between orange and yellow and then held green, which fits the normal charge-complete indication. The current supplied by either source was never measured. During ordinary charging the firmware holds the green channel steady and varies red. Theradome describes a slowly changing light on the charger and specifies ten seconds of solid green for a full charge. [Windows driver setup and COM7 observations](usb-clock-details.md) · [Later light sequence](volume-settings.md#what-the-switch-light-indicated) · [Indicator waveform](../model/indicator.md) · [Theradome charger guide](https://theradome.com/a/docs/troubleshooting/use-and-care-theradome-charger)

## Could the LH40 and LH80 share a controller?

There is stronger evidence for a shared design than the USB name. Table I of Theradome’s US patent 10,112,058 compares its 40- and 80-emitter designs. It lists the controller board as `TD-CONTROLLER-I`, firmware revision 109 and a 20-minute session for **both**. It lists different battery sizes and capacities. This establishes what the patent describes for that generation. HUG likewise presents two models in its interface and selects one bundled HEX in the programming path examined here. [Patent, Table I](https://patents.google.com/patent/US10112058B2/en) · [HUG application analysis](java.md)

The archive contains two LH80 diagnostic menu labels. The firmware’s use of timer, serial-peripheral and real-time clock registers points to the PIC18F87K22 family. The 18F66K22 assembler profile reproduces the archived bytes. The physical chip marking, board revision and original application bytes on the examined LH40 remain unknown. A patched image based on the archive booted and recalibrated on that unit, and the owner reported completing a full treatment. Compatibility with other helmets remains unverified. [Controller evidence](../model/controller.md) · [Firmware inventory](firmware.md) · [Live count-readout update](volume-settings.md#live-count-readout-update)
