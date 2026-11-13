import GameMap from "./components/GameMap";

function App() {
  return (
    <div className="app">
      <div className="topbar">Squad Planner</div>
      <div className="stage">
        <GameMap image_url="/maps/gorodok.webp" width={4064} height={4064} />
      </div>
    </div>
  );
}

export default App;
