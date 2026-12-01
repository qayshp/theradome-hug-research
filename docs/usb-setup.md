# Connect the helmet over USB

Use a USB **data** cable. The EVO LH40 we tested has an FTDI FT-X USB-to-serial bridge (`0403:6015`). The operating system exposes it as a serial port for LH40 History and HUG. A charge light can appear even when the USB data connection is unavailable. [Helmet USB identification](device.md)

## Windows

1. Plug in the helmet and open **Device Manager > Ports (COM & LPT)**. Look for **USB Serial Port (COM…)**. If it appears when you plug in the helmet, use the assigned COM number. The tested laptop assigned **COM7**.
2. If the port is missing or Device Manager shows **Code 28**, try **Windows Update > Advanced options > Optional updates > Driver updates** for a matching FTDI driver. For a manual install, choose the FTDI **Virtual COM Port (VCP)** package that matches **Settings > System > About > System type**. [Microsoft’s driver update instructions](https://support.microsoft.com/en-us/windows/hardware/drivers/update-drivers-through-device-manager-in-windows)

   | Windows system type | Official FTDI download |
   | --- | --- |
   | **x64** (64-bit Intel or AMD) | Choose **Windows (Desktop)** in the **x64 (64-bit)** column. [Direct FTDI x64/x86 driver ZIP](https://ftdichip.com/wp-content/uploads/2025/03/CDM-v2.12.36.20-WHQL-Certified.zip) |
   | **ARM64** (Windows on Arm) | Choose **Windows (Desktop)** in the **ARM** column. The package we used on Windows 11 ARM64 was **2.12.36.20A**. [Direct FTDI ARM64 driver ZIP used in our test](https://ftdichip.com/wp-content/uploads/2026/09/CDM-v2.12.36.20-for-ARM64-WHQL-Certified.zip) |

   FTDI lists the current packages in its **Windows (Desktop)** row. [FTDI VCP download page](https://ftdichip.com/drivers/vcp-drivers/)

3. Use **Extract All** on the ZIP. Find the folder containing `FTDIBUS.inf` and `FTDIPORT.inf`. For the x64 ZIP, use the folder you extracted to. For the ARM64 ZIP, open `ARM64/Release/` inside it. In Device Manager, right-click the FTDI entry with a warning, choose **Update driver > Browse my computer for drivers**, select that folder, and click **Next**.
4. If **USB Serial Converter** shows **OK** but **USB Serial Port** still shows **Code 28**, update **USB Serial Port** too, using the same folder. Both entries were needed on our ARM64 laptop. Check **Ports (COM & LPT)** again and close other programs using that port before connecting with your tool. [FTDI Windows 10/11 manual installation guide](https://ftdichip.com/wp-content/uploads/2023/11/AN_396_FTDI_Drivers_Installation_Guide_for_Windows_10_11.pdf#page=9) · [How we got COM7 working](usb-clock-details.md#windows-arm64-driver-setup)

The FTDI driver exposes the COM port. The [History desktop app’s HUG setup](laptop-history.md#windows-download) supplies the separate software used for helmet communication. A browser-based History app could use the same port through Web Serial after you grant the site access. [Web Serial documentation](https://developer.chrome.com/docs/capabilities/serial/)

## macOS

Start with Apple’s built-in FTDI driver. Its match table includes `0403:6015`, so the expected port is `/dev/cu.usbserial…` without a separate driver download. If an Apple silicon Mac laptop asks to allow the USB accessory, unlock the Mac and choose **Allow** for the data connection. If the helmet appears in System Information under **USB** but no serial port appears, FTDI lists its own macOS VCP package by OS version. Live USB operation with this helmet still needs a Mac test. [Apple USB accessory approval](https://support.apple.com/en-us/102282) · [macOS driver match data](https://gist.github.com/ok-john/9894c9f6e8a082298ba530f69a61fd56) · [FTDI VCP download page](https://ftdichip.com/drivers/vcp-drivers/)

## Linux

The kernel’s `ftdi_sio` driver matches `0403:6015` and normally loads when the helmet is connected. Look for `/dev/ttyUSB…` or a link under `/dev/serial/by-id/`. If that port exists but opening it fails, check your distribution’s serial-port permissions, such as membership in `dialout` on systems that use that group. Live USB operation with this helmet still needs a Linux test. [Linux FTDI device table](https://github.com/torvalds/linux/blob/master/drivers/usb/serial/ftdi_sio.c#L170-L185) · [FT‑X product ID](https://github.com/torvalds/linux/blob/master/drivers/usb/serial/ftdi_sio_ids.h#L17-L26) · [Debian serial-port permissions](https://www.debian.org/doc/manuals/debian-reference/ch01.en.html)

For the current desktop app’s Java and HUG requirements on macOS and Linux, see [Run from source](laptop-history.md#run-from-source).
