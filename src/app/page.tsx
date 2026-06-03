import Image from "next/image";
import CameraNailTryOn from "./components/CameraNailTryOn";

export default function Home() {
  return (
     <main className="min-h-screen p-8 bg-gradient-to-br from-pink-50 to-purple-100">
      <h1 className="text-4xl font-bold text-center text-gray-800 mb-2">
        Virtual Nail Try-On
      </h1>
      <p className="text-center text-gray-600 mb-8">
        Hold your hand in front of the camera to see nail designs!
      </p>
      <CameraNailTryOn />
      <div className="mt-8 text-sm text-gray-500 text-center">
        <p>Make sure you have good lighting and a plain background.</p>
        <p>Works best on Chrome/Edge with camera permissions granted.</p>
      </div>
    </main>
  );
}
